import User, { APPROVAL_ROLES, USER_STATUSES } from '../models/User.js'
import { recordAdminActivity } from '../utils/adminActivity.js'
import { publicUser } from '../utils/auth.js'

export async function listUsers(req, res, next) {
  try {
    const users = await User.find().sort({ createdAt: -1 }).lean()
    return res.json({
      status: 'ok',
      users: users.map((user) => ({
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
      })),
    })
  } catch (error) {
    return next(error)
  }
}

export async function reviewApproval(req, res, next) {
  try {
    const { decision } = req.params
    if (!['approve', 'reject'].includes(decision)) {
      return res.status(400).json({ status: 'error', message: 'Choose approve or reject.' })
    }

    const user = await User.findOneAndUpdate(
      {
        _id: req.params.userId,
        role: { $in: APPROVAL_ROLES },
        status: 'pending',
      },
      { $set: { status: decision === 'approve' ? 'active' : 'rejected' } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!user) {
      const exists = await User.exists({ _id: req.params.userId })
      if (!exists) return res.status(404).json({ status: 'error', message: 'Account not found.' })
      return res.status(409).json({ status: 'error', message: 'This account is not awaiting approval.' })
    }

    await recordAdminActivity({
      actor: req.user,
      action: decision === 'approve' ? 'staff-approved' : 'staff-rejected',
      description: `${decision === 'approve' ? 'Approved' : 'Rejected'} ${user.role}: ${user.fullName}`,
      targetType: 'staff',
      targetId: user._id,
    })
    return res.json({ status: 'ok', user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}

export async function updateAccountStatus(req, res, next) {
  try {
    const { status } = req.body
    if (!['active', 'suspended'].includes(status) || !USER_STATUSES.includes(status)) {
      return res.status(400).json({ status: 'error', message: 'Choose active or suspended.' })
    }
    if (req.params.userId === req.user.id) {
      return res.status(400).json({ status: 'error', message: 'You cannot change your own account status.' })
    }

    const user = await User.findById(req.params.userId).select('+authVersion')
    if (!user) return res.status(404).json({ status: 'error', message: 'Account not found.' })
    if (user.status === 'pending' || user.status === 'rejected') {
      return res.status(409).json({ status: 'error', message: 'Use the approval action for this account.' })
    }
    if (user.role === 'admin' && user.status === 'active' && status !== 'active') {
      const activeAdmins = await User.countDocuments({ role: 'admin', status: 'active' })
      if (activeAdmins <= 1) {
        return res.status(409).json({ status: 'error', message: 'The last active administrator cannot be suspended.' })
      }
    }

    user.status = status
    user.authVersion += 1
    await user.save()
    await recordAdminActivity({
      actor: req.user,
      action: `account-${status}`,
      description: `${status === 'active' ? 'Activated' : 'Suspended'} ${user.role}: ${user.fullName}`,
      targetType: user.role === 'admin' ? 'account' : 'staff',
      targetId: user._id,
    })
    return res.json({ status: 'ok', user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
}
