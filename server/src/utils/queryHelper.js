function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function paginateQuery(
  Model,
  req,
  searchFields = [],
  filterFields = [],
  allowedSorts = ['createdAt', '-createdAt', 'name', '-name', 'status', '-status', 'priority', '-priority']
) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const requestedSort = String(req.query.sort || '-createdAt');
  const sort = allowedSorts.includes(requestedSort) ? requestedSort : '-createdAt';
  const search = String(req.query.search || '').trim();

  const filter = {};
  filterFields.forEach((field) => {
    if (req.query[field] && req.query[field] !== 'All') {
      filter[field] = req.query[field];
    }
  });

  if (search && searchFields.length > 0) {
    const safe = escapeRegex(search);
    filter.$or = searchFields.map((f) => ({ [f]: { $regex: safe, $options: 'i' } }));
  }

  const [items, total] = await Promise.all([
    Model.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Model.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
}
