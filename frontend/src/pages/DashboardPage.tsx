import { Anchor, Grid, Group, Paper, SegmentedControl, Select, SimpleGrid, Stack, Table, Text } from '@mantine/core'
import { IconDroplet, IconFlame, IconRipple, IconTool } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts'
import { Link, useNavigate } from 'react-router'
import { api } from '../api/client'
import type { Production } from '../api/types'
import { ErrorBlock, LoadingBlock, PageHeader, PriorityBadge, StatCard, StatusBadge } from '../components/common'
import { ReportCard } from '../components/ReportCard'
import { isoToMs, lastNDaysIso, monthlyAverages } from '../lib/chart'
import { fmtDate, fmtDayFromMs, fmtMonth, fmtNumber } from '../lib/format'
import { useChartPalette } from '../lib/palette'
import { useAsync } from '../lib/useAsync'

type Metric = 'oilBbl' | 'gasMcf' | 'waterBbl'
type Range = '90' | '365' | 'all'

const METRICS: Record<Metric, { label: string; unit: string; slot: 's1' | 's2' | 's3' }> = {
  oilBbl: { label: 'Petrol', unit: 'bbl/gün', slot: 's1' },
  gasMcf: { label: 'Gaz', unit: 'Mcf/gün', slot: 's2' },
  waterBbl: { label: 'Su', unit: 'bbl/gün', slot: 's3' },
}

export function DashboardPage() {
  const navigate = useNavigate()
  const palette = useChartPalette()
  const [metric, setMetric] = useState<Metric>('oilBbl')
  const [range, setRange] = useState<Range>('365')
  const [fieldId, setFieldId] = useState<string | null>(null)

  const summary = useAsync(() => api.dashboard(), [])
  const fields = useAsync(() => api.fields(), [])
  const latest = summary.data?.latestDate ?? null
  const totals = useAsync(
    () => latest
      ? api.totals({ granularity: 'day', from: range === 'all' ? undefined : lastNDaysIso(latest, Number(range)), fieldId: fieldId ? Number(fieldId) : null })
      : Promise.resolve([] as Production[]),
    [latest, range, fieldId],
  )
  const urgent = useAsync(() => api.maintenance({ status: 'Open', pageSize: 6 }), [])

  const series = useMemo(() => {
    const data = totals.data ?? []
    return (range === 'all' ? monthlyAverages(data) : data).map((p) => ({ t: isoToMs(p.date), v: p[metric] }))
  }, [totals.data, range, metric])

  if (summary.error) return <ErrorBlock message={summary.error} onRetry={summary.reload} />
  if (!summary.data) return <LoadingBlock h={400} />
  const d = summary.data
  const waterCut = d.oilBbl + d.waterBbl > 0 ? (d.waterBbl / (d.oilBbl + d.waterBbl)) * 100 : 0
  const m = METRICS[metric]
  const color = palette[m.slot]

  return (
    <>
      <PageHeader title="Genel bakış" subtitle={`Son ölçüm günü: ${fmtDate(d.latestDate)} · ${d.activeWellCount}/${d.wellCount} kuyu aktif`} />

      <SimpleGrid cols={{ base: 1, xs: 2, lg: 4 }} mb="lg">
        <StatCard label="Günlük petrol" value={fmtNumber(d.oilBbl)} unit="bbl" icon={<IconDroplet size={20} />}
          change={d.oilChangePct} hint="önceki 30 gün ortalamasına göre" />
        <StatCard label="Günlük gaz" value={fmtNumber(d.gasMcf)} unit="Mcf" icon={<IconFlame size={20} />}
          hint={`GOR ${fmtNumber(d.oilBbl ? d.gasMcf / d.oilBbl : 0, 2)} Mcf/bbl`} />
        <StatCard label="Günlük su" value={fmtNumber(d.waterBbl)} unit="bbl" icon={<IconRipple size={20} />}
          hint={`Su kesri %${fmtNumber(waterCut, 1)}`} />
        <StatCard label="Açık bakım" value={fmtNumber(d.openRequests)} icon={<IconTool size={20} />}
          hint={`${d.criticalRequests} kritik · ${d.anomalyRequests} anomali kaynaklı`} onClick={() => navigate('/maintenance')} />
      </SimpleGrid>

      <Paper withBorder radius="md" p="md" mb="lg">
        <Group justify="space-between" mb="md" wrap="wrap" gap="sm">
          <div>
            <Text fw={600}>Toplam {m.label.toLowerCase()} üretimi</Text>
            <Text size="xs" c="dimmed">{range === 'all' ? 'Aylık ortalama günlük üretim' : 'Günlük toplam'} · {m.unit}</Text>
          </div>
          <Group gap="xs" wrap="wrap">
            <Select
              size="xs" w={170} placeholder="Tüm sahalar" clearable aria-label="Saha"
              data={(fields.data ?? []).map((f) => ({ value: String(f.id), label: `${f.name} (${f.region})` }))}
              value={fieldId} onChange={setFieldId}
            />
            <SegmentedControl size="xs" value={metric} onChange={(v) => setMetric(v as Metric)}
              data={(Object.keys(METRICS) as Metric[]).map((k) => ({ value: k, label: METRICS[k].label }))} />
            <SegmentedControl size="xs" value={range} onChange={(v) => setRange(v as Range)}
              data={[{ value: '90', label: '90 gün' }, { value: '365', label: '1 yıl' }, { value: 'all', label: 'Tümü' }]} />
          </Group>
        </Group>
        {totals.error ? <ErrorBlock message={totals.error} onRetry={totals.reload} /> : (
          <div style={{ opacity: totals.loading ? 0.5 : 1, transition: 'opacity 150ms' }}>
            <AreaChart data={series} responsive style={{ width: '100%', height: 320 }} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="fillTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={palette.grid} vertical={false} />
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtMonth}
                tick={{ fill: palette.axis, fontSize: 12 }} stroke={palette.grid} minTickGap={40} />
              <YAxis tickFormatter={(v: number) => fmtNumber(v)} tick={{ fill: palette.axis, fontSize: 12 }} stroke={palette.grid} width={60} />
              <Tooltip
                labelFormatter={(t) => (range === 'all' ? fmtMonth(Number(t)) : fmtDayFromMs(Number(t)))}
                formatter={(v) => [`${fmtNumber(Number(v))} ${m.unit}`, m.label]}
                contentStyle={{ background: palette.surface, borderColor: palette.grid, borderRadius: 8 }}
              />
              <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill="url(#fillTotal)" dot={false} isAnimationActive={false} />
            </AreaChart>
          </div>
        )}
      </Paper>

      <Grid>
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Paper withBorder radius="md" p="md" h="100%">
            <Group justify="space-between" mb="sm">
              <Text fw={600}>Öncelikli açık bakım talepleri</Text>
              <Anchor component={Link} to="/maintenance" size="sm">Tümünü gör</Anchor>
            </Group>
            {urgent.error ? <ErrorBlock message={urgent.error} /> : !urgent.data ? <LoadingBlock h={150} /> : (
              <Table.ScrollContainer minWidth={480}>
                <Table verticalSpacing="xs" highlightOnHover>
                  <Table.Tbody>
                    {urgent.data.items.map((r) => (
                      <Table.Tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/wells/${r.wellId}`)}>
                        <Table.Td w={90}><PriorityBadge priority={r.priority} /></Table.Td>
                        <Table.Td w={70}><Text fw={600} size="sm">{r.wellName}</Text></Table.Td>
                        <Table.Td><Text size="sm" lineClamp={1}>{r.title}</Text></Table.Td>
                        <Table.Td w={130}><StatusBadge status={r.status} /></Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
                {urgent.data.items.length === 0 && <Text c="dimmed" size="sm" ta="center" py="md">Açık talep yok.</Text>}
              </Table.ScrollContainer>
            )}
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Stack h="100%">{d.latestDate && <ReportCard latestDate={d.latestDate} />}</Stack>
        </Grid.Col>
      </Grid>
    </>
  )
}
