export interface TableColumn {
    name: string;
    type: string;
    nullable: boolean;
    unique?: boolean;
    enum?: string[];
}

export interface ImportedField {
    name: string;
    type: string;
    nullable: boolean;
    unique: boolean;
    enumValues: string[];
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
    };
}
