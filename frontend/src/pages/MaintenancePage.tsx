import {
  Anchor, Badge, Button, Drawer, Group, Pagination, Paper, SegmentedControl, Select, SimpleGrid, Stack, Table, Text, Timeline,
} from '@mantine/core'
import { IconMapPin, IconPlus, IconRadar, IconRoute } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api/client'
import type { Maintenance, MaintenanceStatus, RoutePlan, Well } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader, PriorityBadge, SourceBadge, StatCard } from '../components/common'
import { MaintenanceFormModal } from '../components/MaintenanceFormModal'
import { WellMap } from '../components/WellMap'
import { STATUS_LABEL, fmtDateTime, fmtNumber } from '../lib/format'
import { notifyError, notifySuccess } from '../lib/notify'
import { useChartPalette } from '../lib/palette'
import { useAsync } from '../lib/useAsync'

const PAGE_SIZE = 15
const STATUSES = Object.keys(STATUS_LABEL) as MaintenanceStatus[]

export function MaintenancePage() {
  const { session, hasRole } = useAuth()
  const [status, setStatus] = useState<'all' | MaintenanceStatus>('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [routeOpen, setRouteOpen] = useState(false)
  const [scanning, setScanning] = useState(false)

  const list = useAsync(() => api.maintenance({ status: status === 'all' ? null : status, page, pageSize: PAGE_SIZE }), [status, page])
  const wells = useAsync(() => api.wells(), [])
  const canManage = hasRole('Admin', 'Engineer')
  const technicians = useAsync(() => (canManage ? api.users('Technician') : Promise.resolve([])), [canManage])

  async function changeStatus(r: Maintenance, next: MaintenanceStatus, assignee?: number | null) {
    try {
      await api.updateMaintenanceStatus(r.id, next, assignee)
      notifySuccess(`#${r.id} ${STATUS_LABEL[next].toLowerCase()} olarak güncellendi.`)
      list.reload()
    } catch (e) {
      notifyError(e)
    }
  }

  async function scan() {
    setScanning(true)
    try {
      const res = await api.scanAnomalies()
      notifySuccess(res.created > 0 ? `${res.created} yeni anomali talebi açıldı.` : 'Yeni anomali bulunmadı.', 'Anomali taraması')
      list.reload()
    } catch (e) {
      notifyError(e)
    } finally {
      setScanning(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Bakım talepleri"
        subtitle="Öncelik sırasına göre listelenir. Anomali talepleri üretim düşüşlerinden otomatik açılır."
        actions={<>
          {canManage && <Button variant="default" leftSection={<IconRadar size={18} />} loading={scanning} onClick={scan}>Anomali taraması</Button>}
          <Button variant="light" leftSection={<IconRoute size={18} />} onClick={() => setRouteOpen(true)}>Rota oluştur</Button>
          <Button leftSection={<IconPlus size={18} />} onClick={() => setFormOpen(true)}>Yeni talep</Button>
        </>}
      />

      <Paper withBorder radius="md" p="md">
        <SegmentedControl
          mb="md" value={status} onChange={(v) => { setStatus(v as typeof status); setPage(1) }}
          data={[{ value: 'all', label: 'Tümü' }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]}
        />
        {list.error ? <ErrorBlock message={list.error} onRetry={list.reload} /> : !list.data ? <LoadingBlock /> :
          list.data.items.length === 0 ? <EmptyState title="Talep yok" description="Bu filtrede bakım talebi bulunmuyor." /> : (
            <>
              <Table.ScrollContainer minWidth={900}>
                <Table verticalSpacing="sm" highlightOnHover style={{ opacity: list.loading ? 0.5 : 1 }}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th w={95}>Öncelik</Table.Th>
                      <Table.Th w={70}>Kuyu</Table.Th>
                      <Table.Th>Talep</Table.Th>
                      <Table.Th w={125}>Kaynak</Table.Th>
                      <Table.Th w={160}>Atanan</Table.Th>
                      <Table.Th w={170}>Durum</Table.Th>
                      <Table.Th w={120}>Oluşturma</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {list.data.items.map((r) => (
                      <Table.Tr key={r.id}>
                        <Table.Td><PriorityBadge priority={r.priority} /></Table.Td>
                        <Table.Td><Anchor component={Link} to={`/wells/${r.wellId}`} fw={600} size="sm">{r.wellName}</Anchor></Table.Td>
                        <Table.Td>
                          <Text size="sm" fw={500}>{r.title}</Text>
                          {r.description && <Text size="xs" c="dimmed" lineClamp={2}>{r.description}</Text>}
                        </Table.Td>
                        <Table.Td><SourceBadge source={r.source} /></Table.Td>
                        <Table.Td>
                          {canManage ? (
                            <Select
                              size="xs" placeholder="Atanmadı" aria-label={`#${r.id} atanan`}
                              data={(technicians.data ?? []).map((u) => ({ value: String(u.id), label: u.username }))}
                              value={r.assignedToUserId ? String(r.assignedToUserId) : null}
                              onChange={(v) => v && changeStatus(r, r.status, Number(v))}
                            />
                          ) : r.assignedTo ? <Text size="sm">{r.assignedTo}</Text> : r.status !== 'Done' && session ? (
                            <Button size="compact-xs" variant="light" onClick={() => changeStatus(r, 'InProgress', session.userId)}>Üstlen</Button>
                          ) : <Text size="sm" c="dimmed">-</Text>}
                        </Table.Td>
                        <Table.Td>
                          <Select
                            size="xs" allowDeselect={false} aria-label={`#${r.id} durum`}
                            data={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
                            value={r.status} onChange={(v) => v && v !== r.status && changeStatus(r, v as MaintenanceStatus)}
                          />
                        </Table.Td>
                        <Table.Td><Text size="xs" c="dimmed">{fmtDateTime(r.createdAt)}</Text></Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
              <Group justify="space-between" mt="sm">
                <Text size="xs" c="dimmed">{list.data.totalCount} talep</Text>
                <Pagination size="sm" total={Math.max(1, Math.ceil(list.data.totalCount / PAGE_SIZE))} value={page} onChange={setPage} />
              </Group>
            </>
          )}
      </Paper>

      <MaintenanceFormModal opened={formOpen} onClose={() => setFormOpen(false)} onCreated={list.reload} wells={wells.data ?? []} />
      <RouteDrawer opened={routeOpen} onClose={() => setRouteOpen(false)} wells={wells.data ?? []} />
    </>
  )
}

function RouteDrawer({ opened, onClose, wells }: { opened: boolean; onClose: () => void; wells: Well[] }) {
  const palette = useChartPalette()
  const [start, setStart] = useState<string | null>(null)
  const [plan, setPlan] = useState<RoutePlan | null>(null)
  const [requests, setRequests] = useState<Map<number, Maintenance>>(new Map())
  const [busy, setBusy] = useState(false)
  const byId = useMemo(() => new Map(wells.map((w) => [w.id, w])), [wells])

  async function compute() {
    setBusy(true)
    try {
      const startId = start ? Number(start) : wells[0]?.id
      const [p, open, inProgress] = await Promise.all([
        api.route(startId),
        api.maintenance({ status: 'Open', pageSize: 200 }),
        api.maintenance({ status: 'InProgress', pageSize: 200 }),
      ])
      setRequests(new Map([...open.items, ...inProgress.items].map((r) => [r.id, r])))
      setPlan(p)
      if (!start && startId) setStart(String(startId))
    } catch (e) {
      notifyError(e, 'Rota hesaplanamadı')
    } finally {
      setBusy(false)
    }
  }

  // Tam yol (tüm ara kuyular); böylece çizgi düz atlamalar yerine graf kenarlarını izler.
  const path = useMemo(() => {
    if (!plan) return []
    const ids = [plan.startWellId, ...plan.stops.flatMap((s) => s.path.slice(1))]
    return ids.map((id) => byId.get(id)).filter((w): w is Well => !!w).map((w) => [w.latitude, w.longitude] as [number, number])
  }, [plan, byId])

  const markers = useMemo(() => {
    if (!plan) return []
    const stopNo = new Map<number, string>()
    plan.stops.forEach((s, i) => stopNo.set(s.wellId, stopNo.has(s.wellId) ? `${stopNo.get(s.wellId)},${i + 1}` : String(i + 1)))
    return wells.map((w) => ({
      well: w,
      color: w.id === plan.startWellId ? palette.s3 : stopNo.has(w.id) ? palette.s2 : palette.grid,
      label: [w.id === plan.startWellId ? '0' : null, stopNo.get(w.id)].filter(Boolean).join(',') || undefined,
      emphasized: w.id === plan.startWellId || stopNo.has(w.id),
    }))
  }, [plan, wells, palette])

  return (
    <Drawer opened={opened} onClose={onClose} position="right" size="xl" title={<Text fw={700}>Teknisyen rotası</Text>}>
      <Text size="sm" c="dimmed" mb="md">
        Açık ve devam eden talepler önceliğe göre sıralanır; aynı öncelikteki talepler arasında en yakını Dijkstra ile seçilir.
        Kuyular arası yollar, her kuyunun en yakın 3 komşusu ve minimum yayılan ağaç ile modellenir.
      </Text>
      <Group align="flex-end" mb="md">
        <Select
          label="Başlangıç kuyusu" searchable placeholder="Kuyu seçin" style={{ flex: 1 }}
          data={wells.map((w) => ({ value: String(w.id), label: `${w.name} (${w.fieldName})` }))}
          value={start} onChange={setStart}
        />
        <Button leftSection={<IconRoute size={18} />} loading={busy} onClick={compute} disabled={wells.length === 0}>Hesapla</Button>
      </Group>

      {!plan ? <EmptyState title="Rota henüz hesaplanmadı" description="Başlangıç kuyusunu seçip Hesapla'ya basın." /> : (
        <Stack>
          <SimpleGrid cols={2}>
            <StatCard label="Durak" value={String(plan.stops.length)} icon={<IconMapPin size={20} />} />
            <StatCard label="Toplam mesafe" value={fmtNumber(plan.totalKm, 1)} unit="km" icon={<IconRoute size={20} />} />
          </SimpleGrid>
          {plan.unreachableRequestIds.length > 0 && (
            <Badge color="red" variant="light">Ulaşılamayan talepler: {plan.unreachableRequestIds.join(', ')}</Badge>
          )}
          <WellMap height={340} markers={markers} route={path} routeColor={palette.s2} />
          <Timeline active={plan.stops.length} bulletSize={24} lineWidth={2}>
            <Timeline.Item bullet={<Text size="xs" fw={700}>0</Text>} title={`Başlangıç: ${byId.get(plan.startWellId)?.name ?? plan.startWellId}`} />
            {plan.stops.map((s, i) => {
              const r = requests.get(s.requestId)
              return (
                <Timeline.Item key={s.requestId} bullet={<Text size="xs" fw={700}>{i + 1}</Text>}
                  title={<Group gap="xs"><Text fw={600}>{byId.get(s.wellId)?.name}</Text><PriorityBadge priority={s.priority} /></Group>}>
                  <Text size="sm">{r?.title ?? `Talep #${s.requestId}`}</Text>
                  <Text size="xs" c="dimmed" mt={2}>
                    {s.legKm === 0 ? 'Aynı kuyu' : `${fmtNumber(s.legKm, 1)} km`}
                    {s.path.length > 2 && ` · ${s.path.length - 2} ara kuyu üzerinden`}
                  </Text>
                </Timeline.Item>
              )
            })}
          </Timeline>
        </Stack>
      )}
    </Drawer>
  )
}
