import TaskNotification from '../models/TaskNotification.js'

export async function notifyTaskAssignment({ recipient, task, message }) {
  if (!recipient) return
  await TaskNotification.updateOne(
    {
      recipient,
      task: task._id,
      type: 'task-assigned',
      assignmentVersion: task.assignmentVersion,
    },
    {
      $setOnInsert: {
        message,
      },
    },
    { upsert: true, runValidators: true },
  )
}
