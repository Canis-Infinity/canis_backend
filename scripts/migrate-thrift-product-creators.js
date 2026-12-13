const mongoose = require('mongoose');
const env = require('../src/config/env');
const { ThriftUser, ThriftStore } = require('../src/thrift/models');
const { mutate } = require('../src/thrift/services/commerce');

async function backfillCreators() {
  const store = await ThriftStore.findById('shop').select('products').lean();
  if (!store?.products.some((product) => !product.createdBy)) return 0;
  const admins = await ThriftUser.find({ role: 'admin' })
    .select('status')
    .limit(2);
  if (admins.length !== 1 || admins[0].status !== 'active')
    throw new Error('無法確認唯一的現有商品建立者');
  return mutate((state) => {
    let count = 0;
    for (const product of state.products) {
      if (product.createdBy) continue;
      product.createdBy = admins[0].id;
      count++;
    }
    return count;
  });
}

if (require.main === module) {
  mongoose
    .connect(env.mongoUri)
    .then(backfillCreators)
    .then((count) => console.log('已補上商品建立者筆數', count))
    .catch(() => {
      console.error('商品建立者遷移失敗，請檢查連線及管理員數量');
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { backfillCreators };
