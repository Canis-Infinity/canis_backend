const bcrypt = require('bcrypt');
const { profile, changePassword } = require('../debt/validation');
const { SelfUser: User, SelfSession: Session } = require('./models');

const fail = (status, message) => Object.assign(new Error(message), { status });

async function rename(userId, body) {
  const { name } = profile.parse(body);
  const user = await User.findOneAndUpdate(
    { _id: userId, status: 'approved' },
    { $set: { name }, $inc: { __v: 1 } },
    { new: true },
  );
  if (!user) throw fail(401, '請重新登入');
  return { name: user.name };
}

async function updatePassword(account, body) {
  const input = changePassword.parse(body);
  const user = await User.findById(account._id).select('+passwordHash');
  if (!user || user.credentialVersion !== account.credentialVersion)
    throw fail(401, '請重新登入');
  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash)))
    throw fail(422, '目前密碼不正確');

  const result = await User.updateOne(
    { _id: user._id, status: 'approved', passwordHash: user.passwordHash },
    {
      $set: { passwordHash: await bcrypt.hash(input.newPassword, 12) },
      $inc: { credentialVersion: 1, __v: 1 },
    },
  );
  if (!result.modifiedCount) throw fail(409, '帳號已變更，請重新登入後再試');
  // Version checks also reject an old login that finishes after this cleanup.
  await Session.deleteMany({
    user: user._id,
    credentialVersion: { $ne: user.credentialVersion + 1 },
  });
}

module.exports = { rename, updatePassword };
