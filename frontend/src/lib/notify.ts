import { notifications } from '@mantine/notifications'
import { getErrorMessage } from './errors'

export function notifySuccess(message: string, title = 'Tamamlandı') {
  notifications.show({ title, message, color: 'teal' })
}

export function notifyError(err: unknown, title = 'İşlem başarısız') {
  notifications.show({ title, message: getErrorMessage(err), color: 'red' })
}
