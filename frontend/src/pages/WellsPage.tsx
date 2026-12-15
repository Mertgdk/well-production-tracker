import {
  ActionIcon, Badge, Button, Group, Modal, NumberInput, Paper, SegmentedControl, Select, SimpleGrid, Stack, Table, Text, TextInput, Tooltip,
} from '@mantine/core'
import { IconMap2, IconPencil, IconPlus, IconSearch, IconTable, IconTrash } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import type { Field, Well, WellStatus, WellUpsert } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '../components/common'
import { WellMap } from '../components/WellMap'
import { WELL_STATUS_LABEL, fmtDate, fmtNumber } from '../lib/format'
import { notifyError, notifySuccess } from '../lib/notify'
import { useChartPalette } from '../lib/palette'
import { useAsync } from '../lib/useAsync'

export function WellsPage() {
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const palette = useChartPalette()
  const wells = useAsync(() => api.wells(), [])
  const fields = useAsync(() => api.fields(), [])
  const [search, setSearch] = useState('')
  const [fieldId, setFieldId] = useState<string | null>(null)
  const [view, setView] = useState<'table' | 'map'>('table')
  const [editing, setEditing] = useState<Well | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Well | null>(null)

  const canEdit = hasRole('Admin', 'Engineer')
  const canDelete = hasRole('Admin')

  const filtered = useMemo(() => (wells.data ?? []).filter((w) =>
    (!fieldId || w.fieldId === Number(fieldId)) &&
    (!search || `${w.name} ${w.fieldName}`.toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr')))), [wells.data, fieldId, search])

  // Saha renkleri filtre sonucuna değil sahaya bağlıdır (id sırasına göre).
  const fieldColor = useMemo(() => {
    const slots = [palette.s1, palette.s2, palette.s3]
    const ids = (fields.data ?? []).map((f) => f.id).sort((a, b) => a - b)
    return new Map(ids.map((id, i) => [id, slots[i % slots.length]]))
  }, [fields.data, palette])

  return (
    <>
      <PageHeader
        title="Kuyular"
        subtitle={wells.data ? `${filtered.length} / ${wells.data.length} kuyu` : undefined}
        actions={canEdit && <Button leftSection={<IconPlus size={18} />} onClick={() => setEditing('new')}>Yeni kuyu</Button>}
      />

      <Paper withBorder radius="md" p="md">
        <Group mb="md" justify="space-between" wrap="wrap">
          <Group wrap="wrap">
            <TextInput placeholder="Kuyu veya saha ara" leftSection={<IconSearch size={16} />} w={240}
              value={search} onChange={(e) => setSearch(e.currentTarget.value)} aria-label="Ara" />
            <Select placeholder="Tüm sahalar" clearable w={220} aria-label="Saha"
              data={(fields.data ?? []).map((f) => ({ value: String(f.id), label: `${f.name} (${f.region})` }))}
              value={fieldId} onChange={setFieldId} />
          </Group>
          <SegmentedControl value={view} onChange={(v) => setView(v as 'table' | 'map')} data={[
            { value: 'table', label: <Group gap={6} wrap="nowrap"><IconTable size={16} />Tablo</Group> },
            { value: 'map', label: <Group gap={6} wrap="nowrap"><IconMap2 size={16} />Harita</Group> },
          ]} />
        </Group>

        {wells.error ? <ErrorBlock message={wells.error} onRetry={wells.reload} /> : !wells.data ? <LoadingBlock /> :
          filtered.length === 0 ? <EmptyState title="Kuyu bulunamadı" description="Arama veya saha filtresini değiştirin." /> :
          view === 'map' ? (
            <Stack gap="xs">
              <WellMap
                height={480}
                markers={filtered.map((w) => ({ well: w, color: fieldColor.get(w.fieldId) ?? palette.s1 }))}
                onSelect={(w) => navigate(`/wells/${w.id}`)}
              />
              <Group gap="md">
                {(fields.data ?? []).map((f) => (
                  <Group key={f.id} gap={6}>
                    <span style={{ width: 10, height: 10, borderRadius: 10, background: fieldColor.get(f.id) }} />
                    <Text size="xs" c="dimmed">{f.name}</Text>
                  </Group>
                ))}
                <Text size="xs" c="dimmed">· Detay için kuyuya tıklayın</Text>
              </Group>
            </Stack>
          ) : (
            <Table.ScrollContainer minWidth={720}>
              <Table highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Kuyu</Table.Th>
                    <Table.Th>Saha</Table.Th>
                    <Table.Th>Durum</Table.Th>
                    <Table.Th>Konum (enlem, boylam)</Table.Th>
                    <Table.Th>Sondaj tarihi</Table.Th>
                    {(canEdit || canDelete) && <Table.Th w={90} />}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {filtered.map((w) => (
                    <Table.Tr key={w.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/wells/${w.id}`)}>
                      <Table.Td><Text fw={600}>{w.name}</Text></Table.Td>
                      <Table.Td>
                        <Group gap={6} wrap="nowrap">
                          <span style={{ width: 8, height: 8, borderRadius: 8, background: fieldColor.get(w.fieldId) }} />
                          {w.fieldName}
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Badge variant="light" color={w.status === 'Active' ? 'teal' : 'gray'}>{WELL_STATUS_LABEL[w.status]}</Badge>
                      </Table.Td>
                      <Table.Td><Text size="sm" ff="monospace">{fmtNumber(w.latitude, 4)}, {fmtNumber(w.longitude, 4)}</Text></Table.Td>
                      <Table.Td>{fmtDate(w.spudDate)}</Table.Td>
                      {(canEdit || canDelete) && (
                        <Table.Td onClick={(e) => e.stopPropagation()}>
                          <Group gap={4} wrap="nowrap">
                            {canEdit && (
                              <Tooltip label="Düzenle">
                                <ActionIcon variant="subtle" aria-label={`${w.name} düzenle`} onClick={() => setEditing(w)}><IconPencil size={16} /></ActionIcon>
                              </Tooltip>
                            )}
                            {canDelete && (
                              <Tooltip label="Sil">
                                <ActionIcon variant="subtle" color="red" aria-label={`${w.name} sil`} onClick={() => setDeleting(w)}><IconTrash size={16} /></ActionIcon>
                              </Tooltip>
                            )}
                          </Group>
                        </Table.Td>
                      )}
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
      </Paper>

      <WellFormModal
        well={editing} fields={fields.data ?? []} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); wells.reload() }}
      />
      <DeleteWellModal well={deleting} onClose={() => setDeleting(null)} onDeleted={() => { setDeleting(null); wells.reload() }} />
    </>
  )
}

const EMPTY: WellUpsert = { name: '', fieldId: 0, latitude: 37.9, longitude: 40.5, spudDate: '', status: 'Active' }

interface WellFormProps {
  well: Well | 'new' | null
  fields: Field[]
  onClose: () => void
  onSaved: () => void
}

// Form yalnızca pencere açıkken oluşturulur; böylece hep seçili kuyudan başlar.
function WellFormModal(props: WellFormProps) {
  const { well, onClose } = props
  return (
    <Modal opened={well !== null} onClose={onClose} title={<Text fw={700}>{well === 'new' ? 'Yeni kuyu' : 'Kuyuyu düzenle'}</Text>}>
      {well !== null && <WellForm {...props} />}
    </Modal>
  )
}

function WellForm({ well, fields, onClose, onSaved }: WellFormProps) {
  const [form, setForm] = useState<WellUpsert>(() =>
    well && well !== 'new'
      ? { name: well.name, fieldId: well.fieldId, latitude: well.latitude, longitude: well.longitude, spudDate: well.spudDate, status: well.status }
      : { ...EMPTY, fieldId: fields[0]?.id ?? 0, spudDate: new Date().toISOString().slice(0, 10) })
  const [busy, setBusy] = useState(false)
  const [touched, setTouched] = useState(false)

  const set = <K extends keyof WellUpsert>(k: K, v: WellUpsert[K]) => setForm((f) => ({ ...f, [k]: v }))
  const nameError = touched && !form.name.trim() ? 'Kuyu adı gerekli' : null

  async function save() {
    setTouched(true)
    if (!form.name.trim() || !form.fieldId) return
    setBusy(true)
    try {
      const body = { ...form, name: form.name.trim() }
      if (well === 'new') await api.createWell(body)
      else if (well) await api.updateWell(well.id, body)
      notifySuccess(well === 'new' ? `${body.name} eklendi.` : `${body.name} güncellendi.`)
      onSaved()
    } catch (e) {
      notifyError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Stack>
          <TextInput label="Kuyu adı" withAsterisk maxLength={50} value={form.name} error={nameError}
            onChange={(e) => set('name', e.currentTarget.value)} />
          <Select label="Saha" withAsterisk allowDeselect={false}
            data={fields.map((f) => ({ value: String(f.id), label: `${f.name} (${f.region})` }))}
            value={form.fieldId ? String(form.fieldId) : null} onChange={(v) => v && set('fieldId', Number(v))} />
          <SimpleGrid cols={2}>
            <NumberInput label="Enlem" decimalScale={5} min={-90} max={90} value={form.latitude}
              onChange={(v) => set('latitude', Number(v))} />
            <NumberInput label="Boylam" decimalScale={5} min={-180} max={180} value={form.longitude}
              onChange={(v) => set('longitude', Number(v))} />
          </SimpleGrid>
          <SimpleGrid cols={2}>
            <TextInput label="Sondaj tarihi" type="date" value={form.spudDate} onChange={(e) => set('spudDate', e.currentTarget.value)} />
            <Select label="Durum" allowDeselect={false} value={form.status} onChange={(v) => v && set('status', v as WellStatus)}
              data={(Object.keys(WELL_STATUS_LABEL) as WellStatus[]).map((s) => ({ value: s, label: WELL_STATUS_LABEL[s] }))} />
          </SimpleGrid>
          <Group justify="flex-end" mt="sm">
            <Button variant="default" onClick={onClose}>Vazgeç</Button>
            <Button type="submit" loading={busy}>Kaydet</Button>
          </Group>
        </Stack>
      </form>
  )
}

function DeleteWellModal({ well, onClose, onDeleted }: { well: Well | null; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  async function confirm() {
    if (!well) return
    setBusy(true)
    try {
      await api.deleteWell(well.id)
      notifySuccess(`${well.name} silindi.`)
      onDeleted()
    } catch (e) {
      notifyError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal opened={well !== null} onClose={onClose} title={<Text fw={700}>Kuyuyu sil</Text>}>
      <Text size="sm"><b>{well?.name}</b> kuyusu, tüm üretim kayıtları, ekipmanı ve bakım talepleriyle birlikte kalıcı olarak silinecek. Bu işlem geri alınamaz.</Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" onClick={onClose}>Vazgeç</Button>
        <Button color="red" loading={busy} onClick={confirm}>Sil</Button>
      </Group>
    </Modal>
  )
}
