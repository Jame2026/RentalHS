export type Pagination = { page: number; size: number };
export type Paginated<T> = Pagination & { items: T[]; total: number };
