import {
  AlertCircle,
  Droplets,
  HelpCircle,
  Sparkles,
  Trash2,
  Wind,
  Wrench,
} from 'lucide-react'

export const COMPLAINT_CATEGORY_ITEMS = [
  { key: 'dirty-floor', label: 'Dirty floor', icon: Sparkles },
  { key: 'dirty-washroom', label: 'Dirty washroom', icon: Sparkles },
  { key: 'water-leakage', label: 'Water leakage', icon: Droplets },
  { key: 'overflowing-dustbin', label: 'Overflowing dustbin', icon: Trash2 },
  { key: 'bad-smell', label: 'Bad smell', icon: Wind },
  { key: 'unclean-classroom', label: 'Unclean classroom', icon: AlertCircle },
  { key: 'broken-sanitation-facilities', label: 'Broken sanitation facilities', icon: Wrench },
  { key: 'other-hygiene-issues', label: 'Other hygiene issues', icon: HelpCircle },
]

export const COMPLAINT_STATUS_STEPS = ['open', 'assigned', 'in-progress', 'resolved', 'closed']

export const COMPLAINT_STATUS_NAMES = {
  open: 'Open',
  assigned: 'Assigned',
  'in-progress': 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
}

export function complaintCategoryLabel(key) {
  return COMPLAINT_CATEGORY_ITEMS.find((item) => item.key === key)?.label || key
}
