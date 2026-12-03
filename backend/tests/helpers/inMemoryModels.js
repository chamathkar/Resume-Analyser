import mongoose from "mongoose";

function matchesFilter(doc, filter) {
  return Object.entries(filter).every(([key, val]) => {
    const docVal = doc[key];
    return String(docVal) === String(val);
  });
}

class QueryWrapper {
  constructor(resolver) {
    this._resolver = resolver;
    this._sortField = null;
    this._sortDir = 1;
  }

  select() {
    return this;
  }

  sort(spec) {
    const [[field, dir]] = Object.entries(spec);
    this._sortField = field;
    this._sortDir = dir;
    return this;
  }

  async exec() {
    let result = await this._resolver();
    if (Array.isArray(result) && this._sortField) {
      result = [...result].sort((a, b) =>
        a[this._sortField] < b[this._sortField] ? -this._sortDir : this._sortDir
      );
    }
    return result;
  }

  then(resolve, reject) {
    return this.exec().then(resolve, reject);
  }
}

export function createInMemoryModel() {
  const store = [];

  return {
    _store: store,

    async create(data) {
      const now = new Date();
      const doc = {
        ...data,
        _id: new mongoose.Types.ObjectId(),
        createdAt: now,
        updatedAt: now,
        async save() {
          this.updatedAt = new Date();
          return this;
        },
      };
      store.push(doc);
      return doc;
    },

    findOne(filter) {
      return new QueryWrapper(async () => store.find((d) => matchesFilter(d, filter)) || null);
    },

    findById(id) {
      return new QueryWrapper(async () => store.find((d) => String(d._id) === String(id)) || null);
    },

    find(filter) {
      return new QueryWrapper(async () => store.filter((d) => matchesFilter(d, filter)));
    },

    async findOneAndDelete(filter) {
      const idx = store.findIndex((d) => matchesFilter(d, filter));
      if (idx === -1) return null;
      const [removed] = store.splice(idx, 1);
      return removed;
    },
  };
}
