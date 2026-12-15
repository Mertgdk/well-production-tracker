import { Button, Group, Modal, SegmentedControl, Select, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { useState } from 'react'
import { api } from '../api/client'
import type { Equipment, Priority, Well } from '../api/types'
import { PRIORITIES, PRIORITY_LABEL } from '../lib/format'
import { notifyError, notifySuccess } from '../lib/notify'
import { useAsync } from '../lib/useAsync'

interface Props {
  opened: boolean
  onClose: () => void
  onCreated: () => void
  wells: Well[]
  defaultWellId?: number
}

// Form yalnızca pencere açıkken oluşturulur; böylece her açılış temiz bir durumla başlar.
export function MaintenanceFormModal({ opened, onClose, ...rest }: Props) {
  return (
    <Modal opened={opened} onClose={onClose} title={<Text fw={700}>Yeni bakım talebi</Text>} size="lg">
      {opened && <MaintenanceForm onClose={onClose} {...rest} />}
    </Modal>
  )
}

function MaintenanceForm({ onClose, onCreated, wells, defaultWellId }: Omit<Props, 'opened'>) {
  const [wellId, setWellId] = useState<string | null>(defaultWellId ? String(defaultWellId) : null)
  const [equipmentId, setEquipmentId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<Priority>('Medium')
  const [submitting, setSubmitting] = useState(false)
  const [touched, setTouched] = useState(false)
  const equipment = useAsync(() => (wellId ? api.equipment(Number(wellId)) : Promise.resolve([] as Equipment[])), [wellId])
  const equipmentOptions = wellId && !equipment.loading ? equipment.data ?? [] : []

  const titleError = touched && !title.trim() ? 'Başlık gerekli' : null
  const wellError = touched && !wellId ? 'Kuyu seçin' : null

  async function submit() {
    setTouched(true)
    if (!wellId || !title.trim()) return
    setSubmitting(true)
    try {
      await api.createMaintenance({
        wellId: Number(wellId),
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        equipmentId: equipmentId ? Number(equipmentId) : null,
      })
      notifySuccess('Bakım talebi oluşturuldu.')
      onCreated()
      onClose()
    } catch (e) {
      notifyError(e)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <Stack>
        <Group grow align="flex-start">
          <Select
            label="Kuyu" placeholder="Kuyu seçin" searchable withAsterisk
            data={wells.map((w) => ({ value: String(w.id), label: `${w.name} (${w.fieldName})` }))}
            value={wellId} onChange={(v) => { setWellId(v); setEquipmentId(null) }} error={wellError}
          />
          <Select
            label="Ekipman" placeholder={wellId ? 'İsteğe bağlı' : 'Önce kuyu seçin'} clearable
            disabled={equipmentOptions.length === 0}
            data={equipmentOptions.map((e) => ({ value: String(e.id), label: `${e.type} - ${e.serialNo}` }))}
            value={equipmentId} onChange={setEquipmentId}
          />
        </Group>
        <TextInput
          label="Başlık" placeholder="Örn. ESP pompasında titreşim" withAsterisk maxLength={200}
          value={title} onChange={(e) => setTitle(e.currentTarget.value)} error={titleError}
        />
        <Textarea
          label="Açıklama" placeholder="Gözlem, ölçüm, yapılması gerekenler..." autosize minRows={3} maxLength={2000}
          value={description} onChange={(e) => setDescription(e.currentTarget.value)}
        />
        <div>
          <Text size="sm" fw={500} mb={4}>Öncelik</Text>
          <SegmentedControl
            fullWidth value={priority} onChange={(v) => setPriority(v as Priority)}
            data={[...PRIORITIES].reverse().map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
          />
        </div>
        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button type="submit" loading={submitting}>Talep oluştur</Button>
        </Group>
      </Stack>
    </form>
  )
}
