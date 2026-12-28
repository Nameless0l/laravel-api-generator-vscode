import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { rebuildEntity, rebuiltSchema } from '../services/entityRebuild';

function project(files: Record<string, string>): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lag-rebuild-'));
    for (const [file, content] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), content);
    }
    return root;
}

const createPosts = `<?php
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('posts', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('slug')->unique();
            $table->text('body')->nullable();
            $table->integer('views')->default('0');
            $table->enum('status', ['draft', 'published']);
            $table->timestamps();
            $table->softDeletes();
            $table->foreignId('category_id')->constrained('categories')->cascadeOnDelete();
        });
    }
};
`;

const postModel = `<?php
class Post extends Model
{
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        return ['status' => PostStatus::class, 'tone' => PostTone::class];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class);
    }
}
`;

test('an entity generated before 4.1 is read back from its migrations, model and enums', () => {
    const root = project({
        'database/migrations/2026_10_26_195349_create_posts_table.php': createPosts,
        'database/migrations/2026_10_27_100000_add_tone_to_posts_table.php': `<?php Schema::table('posts', function (Blueprint $table) { $table->string('tone')->nullable(); });`,
        'database/migrations/2026_10_26_195348_create_categories_table.php': `<?php Schema::create('categories', function (Blueprint $table) { $table->string('name'); });`,
        'app/Models/Post.php': postModel,
        'app/Enums/PostTone.php': `<?php enum PostTone: string { case Calm = 'calm'; case Loud = 'loud'; }`,
    });

    assert.deepEqual(rebuildEntity(root, 'Post'), {
        entity: {
            fields: {
                title: { type: 'string' },
                slug: { type: 'string', unique: true },
                body: { type: 'text', nullable: true },
                views: { type: 'integer', default: '0' },
                status: { type: 'string', enum: ['draft', 'published'] },
                tone: { type: 'string', enum: ['calm', 'loud'], nullable: true },
            },
            relations: { category: 'belongsTo Category', tags: 'belongsToMany Tag' },
            soft_deletes: true,
        },
        options: { pest: false, queryBuilder: false, jsonApi: false, mcp: false },
    });
});

test('the custom names of the relations are read back from the model or the migration', () => {
    const rental = (borrower: string): string =>
        project({
            'database/migrations/2026_01_01_000000_create_rentals_table.php': `<?php Schema::create('rentals', function (Blueprint $table) {
                $table->id();
                $table->integer('days');
                $table->foreignId('reader_id')->constrained('readers')->cascadeOnDelete();
            });`,
            'app/Models/Rental.php': `<?php class Rental extends Model {
                public function borrower(): BelongsTo
                {
                    return $this->belongsTo(${borrower});
                }
                public function stickers(): BelongsToMany
                {
                    return $this->belongsToMany(Sticker::class, 'rental_labels');
                }
                public function payments(): HasMany
                {
                    return $this->hasMany(Payment::class, 'contract_id');
                }
            }`,
        });

    for (const borrower of ["Reader::class, 'reader_id'", 'Reader::class']) {
        assert.deepEqual(rebuildEntity(rental(borrower), 'Rental')?.entity, {
            fields: { days: { type: 'integer' } },
            relations: {
                borrower: { type: 'belongsTo', model: 'Reader', foreignKey: 'reader_id' },
                stickers: { type: 'belongsToMany', model: 'Sticker', pivotTable: 'rental_labels' },
                payments: { type: 'hasMany', model: 'Payment', foreignKey: 'contract_id' },
            },
        });
    }
});

test('optional parents and column sizes are read back for a package that writes them', () => {
    const invoices = (version: string): string =>
        project({
            'vendor/composer/installed.json': JSON.stringify({ packages: [{ name: 'nameless/laravel-api-generator', version }] }),
            'database/migrations/2026_01_01_000000_create_invoices_table.php': `<?php Schema::create('invoices', function (Blueprint $table) {
                $table->id();
                $table->string('reference', 255);
                $table->string('address', 500);
                $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
                $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            });`,
            'app/Models/Invoice.php': `<?php class Invoice extends Model {
                public function customer(): BelongsTo { return $this->belongsTo(Customer::class); }
                public function company(): BelongsTo { return $this->belongsTo(Company::class); }
            }`,
        });

    assert.deepEqual(rebuildEntity(invoices('4.3.0'), 'Invoice')?.entity.fields, {
        reference: { type: 'string' },
        address: { type: 'string', rules: 'max:500' },
        customer_id: { type: 'bigint', nullable: true },
    });
    assert.deepEqual(rebuildEntity(invoices('4.2.0'), 'Invoice')?.entity.fields, {
        reference: { type: 'string' },
        address: { type: 'string' },
    });
});

test('the options come from the files the entity was generated with', () => {
    const root = project({
        'database/migrations/2026_01_01_000000_create_people_table.php': `<?php Schema::create('people', function (Blueprint $table) { $table->string('code')->primary(); });`,
        'tests/Feature/PersonControllerTest.php': "<?php\n\nit('lists people', function () {});\n",
        'app/Services/PersonService.php': '<?php use Spatie\\QueryBuilder\\QueryBuilder;',
        'app/Http/Resources/PersonResource.php': '<?php class PersonResource extends JsonResource {}',
    });

    assert.deepEqual(rebuildEntity(root, 'Person'), {
        entity: { fields: { code: { type: 'string', primary: true } } },
        options: { pest: true, queryBuilder: true, jsonApi: false, mcp: false },
    });
});

test('without a migration creating the table there is nothing to rebuild', () => {
    const root = project({ 'database/migrations/2026_01_01_000000_add_tone_to_posts_table.php': `<?php Schema::table('posts', fn ($table) => $table->string('tone'));` });

    assert.equal(rebuildEntity(root, 'Post'), undefined);
});

test('the rebuilt entity is sent with the options picked on the review screen', () => {
    const entity = { fields: { title: { type: 'string' } } };

    assert.deepEqual(rebuiltSchema('Post', entity, { pest: true, queryBuilder: false, jsonApi: true, mcp: true }), { options: { pest: true, json_api: true, mcp: true }, entities: { Post: entity } });
    assert.deepEqual(rebuiltSchema('Post', entity, { pest: false, queryBuilder: false, jsonApi: false, mcp: false }), { entities: { Post: entity } });
});
