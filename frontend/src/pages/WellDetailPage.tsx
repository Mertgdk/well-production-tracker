import { Anchor, Badge, Button, Grid, Group, Pagination, Paper, SegmentedControl, SimpleGrid, Stack, Table, Text, Tooltip as MTooltip } from '@mantine/core'
import { IconArrowLeft, IconChartLine, IconInfoCircle, IconPlus, IconTrendingDown } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { CartesianGrid, ComposedChart, Legend, Line, Scatter, Tooltip, XAxis, YAxis } from 'recharts'
import { Link, useParams } from 'react-router'
import { api } from '../api/client'
import type { Production } from '../api/types'
import { ErrorBlock, LoadingBlock, PageHeader, PriorityBadge, StatCard, StatusBadge } from '../components/common'
import { MaintenanceFormModal } from '../components/MaintenanceFormModal'
import { buildWellChartRows, lastNDaysIso, type WellChartRow } from '../lib/chart'
import { WELL_STATUS_LABEL, fmtDate, fmtDayFromMs, fmtMonth, fmtNumber } from '../lib/format'
import { useChartPalette, type ChartPalette } from '../lib/palette'
import { useAsync } from '../lib/useAsync'

// API bir sayfayı 1000 satırla sınırlar; uzun aralıklar sayfa sayfa çekilir.
async function fetchAllProduction(wellId: number, from?: string): Promise<Production[]> {
  const out: Production[] = []
  for (let page = 1; ; page++) {
    const res = await api.production({ wellId, from, page, pageSize: 1000 })
    out.push(...res.items)
    if (out.length >= res.totalCount || res.items.length === 0) return out
  }
}

export function WellDetailPage() {
  const id = Number(useParams().id)
  const palette = useChartPalette()
  const [range, setRange] = useState<'365' | 'all'>('365')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)

  const well = useAsync(() => api.well(id), [id])
  const forecast = useAsync(() => api.forecast(id, 12), [id])
  const anomalies = useAsync(() => api.anomalies(id, 1095), [id])
  const equipment = useAsync(() => api.equipment(id), [id])
  const requests = useAsync(() => api.maintenance({ wellId: id, pageSize: 10 }), [id])
  const latest = useAsync(() => api.production({ wellId: id, pageSize: 1, desc: true }), [id])
  const latestDate = latest.data?.items[0]?.date
  const history = useAsync(
    () => latestDate ? fetchAllProduction(id, range === 'all' ? undefined : lastNDaysIso(latestDate, 365)) : Promise.resolve([]),
    [id, range, latestDate],
  )
  const table = useAsync(() => api.production({ wellId: id, page, pageSize: 15, desc: true }), [id, page])
  const allWells = useAsync(() => api.wells(), [])

  const rows = useMemo(() => {
    const fromDate = history.data?.[0]?.date
    const visibleAnomalies = (anomalies.data ?? []).filter((a) => !fromDate || a.date >= fromDate)
    return buildWellChartRows(history.data ?? [], forecast.data?.fit ?? null, forecast.data?.points ?? [], visibleAnomalies)
  }, [history.data, forecast.data, anomalies.data])

  if (well.error) return <ErrorBlock message={well.error} onRetry={well.reload} />
  if (!well.data) return <LoadingBlock h={400} />
  const w = well.data
  const fit = forecast.data?.fit
  const next12 = forecast.data?.points.reduce((s, p) => s + p.oilBbl, 0)

  return (
    <>
      <Anchor component={Link} to="/wells" size="sm" c="dimmed">
        <Group gap={4}><IconArrowLeft size={14} />Kuyular</Group>
      </Anchor>
      <PageHeader
        title={<Group gap="sm">{w.name}<Badge variant="light" color={w.status === 'Active' ? 'teal' : 'gray'}>{WELL_STATUS_LABEL[w.status]}</Badge></Group>}
        subtitle={`${w.fieldName} · ${fmtNumber(w.latitude, 4)}, ${fmtNumber(w.longitude, 4)} · Sondaj ${fmtDate(w.spudDate)}`}
        actions={<Button leftSection={<IconPlus size={18} />} onClick={() => setFormOpen(true)}>Bakım talebi aç</Button>}
      />

      <SimpleGrid cols={{ base: 1, xs: 2, lg: 4 }} mb="lg">
        <StatCard label="Başlangıç debisi (qi)" value={fit ? fmtNumber(fit.qi) : '-'} unit="bbl/gün" icon={<IconChartLine size={20} />}
          hint={fit ? `Uyum başlangıcı ${fmtDate(fit.startDate)}` : undefined} />
        <StatCard label="Yıllık azalım (D)" value={fit ? `%${fmtNumber(fit.annualDecline * 100, 1)}` : '-'} icon={<IconTrendingDown size={20} />}
          hint={fit ? `Günlük D = ${fit.dailyDecline.toExponential(3)}` : undefined} />
        <StatCard label="Uyum kalitesi (R²)" value={fit ? fmtNumber(fit.rSquared, 3) : '-'} icon={<IconInfoCircle size={20} />}
          hint="ln(q) üzerinde doğrusal regresyon" />
        <StatCard label="12 aylık tahmin" value={next12 != null ? fmtNumber(next12) : '-'} unit="bbl" icon={<IconChartLine size={20} />}
          hint="Arps üstel azalım modeli" />
      </SimpleGrid>

      <Paper withBorder radius="md" p="md" mb="lg">
        <Group justify="space-between" mb="md" wrap="wrap">
          <div>
            <Text fw={600}>Petrol üretimi, azalım eğrisi ve tahmin</Text>
            <Text size="xs" c="dimmed">bbl/gün · tahmin noktaları aylık ortalama debi</Text>
          </div>
          <SegmentedControl size="xs" value={range} onChange={(v) => setRange(v as '365' | 'all')}
            data={[{ value: '365', label: 'Son 1 yıl' }, { value: 'all', label: 'Tüm geçmiş' }]} />
        </Group>
        {history.error || forecast.error ? <ErrorBlock message={(history.error || forecast.error)!} onRetry={() => { history.reload(); forecast.reload() }} /> :
          !history.data || !forecast.data ? <LoadingBlock h={340} /> : <WellChart rows={rows} palette={palette} />}
      </Paper>

      <Grid>
        <Grid.Col span={{ base: 12, lg: 7 }}>
          <Paper withBorder radius="md" p="md" h="100%">
            <Text fw={600} mb="sm">Günlük üretim kayıtları</Text>
            {table.error ? <ErrorBlock message={table.error} onRetry={table.reload} /> : !table.data ? <LoadingBlock /> : (
              <>
                <Table.ScrollContainer minWidth={420}>
                  <Table striped verticalSpacing={6} style={{ opacity: table.loading ? 0.5 : 1 }}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Tarih</Table.Th>
                        <Table.Th ta="right">Petrol (bbl)</Table.Th>
                        <Table.Th ta="right">Gaz (Mcf)</Table.Th>
                        <Table.Th ta="right">Su (bbl)</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {table.data.items.map((p) => (
                        <Table.Tr key={p.date}>
                          <Table.Td>{fmtDate(p.date)}</Table.Td>
                          <Table.Td ta="right">{fmtNumber(p.oilBbl, 1)}</Table.Td>
                          <Table.Td ta="right">{fmtNumber(p.gasMcf, 1)}</Table.Td>
                          <Table.Td ta="right">{fmtNumber(p.waterBbl, 1)}</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
                <Group justify="space-between" mt="sm">
                  <Text size="xs" c="dimmed">{fmtNumber(table.data.totalCount)} kayıt</Text>
                  <Pagination size="sm" total={Math.ceil(table.data.totalCount / table.data.pageSize)} value={page} onChange={setPage} siblings={1} />
                </Group>
              </>
            )}
          </Paper>
        </Grid.Col>

        <Grid.Col span={{ base: 12, lg: 5 }}>
          <Stack>
            <Paper withBorder radius="md" p="md">
              <Group justify="space-between" mb="sm">
                <Text fw={600}>Tespit edilen anomaliler</Text>
                <MTooltip multiline w={260} label="Önceki 30 günün ortalama ve standart sapmasına göre z < -3 ve en az %20 düşüş olan günler.">
                  <IconInfoCircle size={16} style={{ opacity: 0.6 }} />
                </MTooltip>
              </Group>
              {anomalies.error ? <ErrorBlock message={anomalies.error} /> : !anomalies.data ? <LoadingBlock h={80} /> :
                anomalies.data.length === 0 ? <Text size="sm" c="dimmed">Son 3 yılda anomali yok.</Text> : (
                  <Table verticalSpacing={4}>
                    <Table.Thead>
                      <Table.Tr><Table.Th>Tarih</Table.Th><Table.Th ta="right">Değer</Table.Th><Table.Th ta="right">30g ort.</Table.Th><Table.Th ta="right">z</Table.Th></Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {anomalies.data.map((a) => (
                        <Table.Tr key={a.date}>
                          <Table.Td>{fmtDate(a.date)}</Table.Td>
                          <Table.Td ta="right">{fmtNumber(a.value, 1)}</Table.Td>
                          <Table.Td ta="right">{fmtNumber(a.mean, 1)}</Table.Td>
                          <Table.Td ta="right"><Text span fw={600} c="red" size="sm">{fmtNumber(a.z, 1)}</Text></Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                )}
            </Paper>

            <Paper withBorder radius="md" p="md">
              <Text fw={600} mb="sm">Bakım talepleri</Text>
              {!requests.data ? <LoadingBlock h={80} /> : requests.data.items.length === 0 ? <Text size="sm" c="dimmed">Bu kuyu için talep yok.</Text> : (
                <Stack gap="xs">
                  {requests.data.items.map((r) => (
                    <Group key={r.id} justify="space-between" wrap="nowrap" gap="xs">
                      <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                        <PriorityBadge priority={r.priority} />
                        <Text size="sm" truncate>{r.title}</Text>
                      </Group>
                      <StatusBadge status={r.status} />
                    </Group>
                  ))}
                </Stack>
              )}
            </Paper>

            <Paper withBorder radius="md" p="md">
              <Text fw={600} mb="sm">Ekipman</Text>
              {!equipment.data ? <LoadingBlock h={60} /> : (
                <Stack gap={6}>
                  {equipment.data.map((e) => (
                    <Group key={e.id} justify="space-between">
                      <Text size="sm">{e.type}</Text>
                      <Text size="xs" c="dimmed" ff="monospace">{e.serialNo} · {fmtDate(e.installedAt)}</Text>
                    </Group>
                  ))}
                </Stack>
              )}
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>

      <MaintenanceFormModal
        opened={formOpen} onClose={() => setFormOpen(false)} onCreated={requests.reload}
        wells={allWells.data ?? [w]} defaultWellId={w.id}
      />
    </>
  )
}

const SERIES_LABEL: Record<string, string> = { actual: 'Gerçek üretim', fitted: 'Arps azalım eğrisi', forecast: '12 aylık tahmin', anomaly: 'Anomali' }

function WellChart({ rows, palette }: { rows: WellChartRow[]; palette: ChartPalette }) {
  return (
    <ComposedChart data={rows} responsive style={{ width: '100%', height: 340 }} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid stroke={palette.grid} vertical={false} />
      <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtMonth}
        tick={{ fill: palette.axis, fontSize: 12 }} stroke={palette.grid} minTickGap={40} />
      <YAxis tickFormatter={(v: number) => fmtNumber(v)} tick={{ fill: palette.axis, fontSize: 12 }} stroke={palette.grid} width={50} />
      <Tooltip
        labelFormatter={(t) => fmtDayFromMs(Number(t))}
        formatter={(v, name) => [`${fmtNumber(Number(v), 1)} bbl/gün`, SERIES_LABEL[String(name)] ?? String(name)]}
        contentStyle={{ background: palette.surface, borderColor: palette.grid, borderRadius: 8 }}
      />
      <Legend formatter={(name) => SERIES_LABEL[String(name)] ?? name} wrapperStyle={{ fontSize: 13 }} />
      <Line dataKey="actual" name="actual" stroke={palette.s1} strokeWidth={1.5} dot={false} isAnimationActive={false} connectNulls={false} />
      <Line dataKey="fitted" name="fitted" stroke={palette.s3} strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
      <Line dataKey="forecast" name="forecast" stroke={palette.s2} strokeWidth={2} strokeDasharray="4 3" dot={{ r: 3 }} isAnimationActive={false} connectNulls />
      <Scatter dataKey="anomaly" name="anomaly" fill={palette.critical} stroke={palette.surface} strokeWidth={2} shape="circle" isAnimationActive={false} />
    </ComposedChart>
  )
}
