export interface TableColumn {
    name: string;
    type: string;
    nullable: boolean;
    unique?: boolean;
    enum?: string[];
    default?: string | null;
    auto_increment?: boolean;
}

export interface TableDescription {
    table: string;
    columns: TableColumn[];
    soft_deletes: boolean;
    primary_key?: TableColumn | null;
}

export interface ImportedField {
    name: string;
    type: string;
    nullable: boolean;
    unique: boolean;
    enumValues: string[];
    default?: string;
    primary: boolean;
}

/**
 * The package numbers the id itself, so only a key the database does not number is a field.
 */
export function importedFields(description: TableDescription): ImportedField[] {
    const key = description.primary_key;
    const fields = description.columns.map(importedField);
    if (!key || key.auto_increment) {
        return fields;
    }

    return [{ ...importedField({ ...key, default: null }), primary: true }, ...fields.filter((field) => field.name !== key.name)];
}

/**
 * The form separates enum values with commas, so a value that holds one stays in a string field.
 */
export function importedField(column: TableColumn): ImportedField {
    const values = column.enum ?? [];
    const isEnum = values.length > 0 && !values.some((value) => value.includes(','));

    return {
        name: column.name,
        type: isEnum ? 'enum' : column.type,
        nullable: column.nullable,
        unique: column.unique === true,
        enumValues: isEnum ? values : [],
        ...(column.default ? { default: column.default } : {}),
        primary: false,
    };
}
