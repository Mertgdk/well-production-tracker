import { Button, Group, Paper, Select, Text, ThemeIcon } from '@mantine/core'
import { IconFileSpreadsheet } from '@tabler/icons-react'
import { useState } from 'react'
import { api } from '../api/client'
import { saveBlob } from '../lib/download'
import { MONTH_NAMES } from '../lib/format'
import { notifyError, notifySuccess } from '../lib/notify'

// Varsayılan, son veri tarihinden önceki tamamlanmış aydır.
export function ReportCard({ latestDate }: { latestDate: string }) {
  const [y, m] = latestDate.split('-').map(Number)
  const def = new Date(Date.UTC(y, m - 2, 1)) // son verinin bir önceki ayı
  const [year, setYear] = useState(String(def.getUTCFullYear()))
  const [month, setMonth] = useState(String(def.getUTCMonth() + 1))
  const [busy, setBusy] = useState(false)

  const years = Array.from({ length: 4 }, (_, i) => String(y - i))

  async function download() {
    setBusy(true)
    try {
      const blob = await api.monthlyReport(Number(year), Number(month))
      saveBlob(blob, `uretim-raporu-${year}-${month.padStart(2, '0')}.xlsx`)
      notifySuccess(`${MONTH_NAMES[Number(month) - 1]} ${year} raporu indirildi.`)
    } catch (e) {
      notifyError(e, 'Rapor indirilemedi')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Paper withBorder p="md" radius="md" h="100%">
      <Group gap="sm" mb="xs" wrap="nowrap">
        <ThemeIcon color="teal" variant="light" size={34} radius="md"><IconFileSpreadsheet size={20} /></ThemeIcon>
        <div>
          <Text fw={600}>Aylık üretim raporu</Text>
          <Text size="xs" c="dimmed">Kuyu bazında petrol, gaz, su ve su kesri (.xlsx)</Text>
        </div>
      </Group>
      <Group grow mt="md">
        <Select label="Yıl" data={years} value={year} onChange={(v) => v && setYear(v)} allowDeselect={false} />
        <Select
          label="Ay" allowDeselect={false} value={month} onChange={(v) => v && setMonth(v)}
          data={MONTH_NAMES.map((m, i) => ({ value: String(i + 1), label: m }))}
        />
      </Group>
      <Button fullWidth mt="md" color="teal" leftSection={<IconFileSpreadsheet size={18} />} loading={busy} onClick={download}>
        Excel indir
      </Button>
    </Paper>
  )
}
