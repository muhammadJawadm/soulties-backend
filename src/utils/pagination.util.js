/**
 * Parses ?page=&limit= (or ?skip=&take= for backwards compatibility).
 * Default limit is generous so existing clients that expect "everything" keep working,
 * but it is always capped.
 */
export const parsePagination = (query = {}, { defaultLimit = 50, maxLimit = 100 } = {}) => {
  const num = (v) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  let limit = num(query.limit) ?? num(query.take) ?? defaultLimit;
  limit = Math.min(Math.max(limit, 1), maxLimit);
  let skip;
  if (query.skip !== undefined && num(query.skip) !== undefined) skip = num(query.skip);
  else {
    const page = Math.max(num(query.page) ?? 1, 1);
    skip = (page - 1) * limit;
  }
  return { skip, take: limit, page: Math.floor(skip / limit) + 1, limit };
};

export const pageMeta = ({ page, limit }, total) => ({
  page,
  limit,
  total,
  totalPages: Math.max(Math.ceil(total / limit), 1),
});
