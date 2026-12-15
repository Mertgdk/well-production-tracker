import { Alert, Badge, Button, Center, Group, Loader, Paper, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { IconAlertCircle, IconArrowDownRight, IconArrowUpRight, IconRadar } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { MaintenanceSource, MaintenanceStatus, Priority } from '../api/types'
import { PRIORITY_COLOR, PRIORITY_LABEL, SOURCE_LABEL, STATUS_COLOR, STATUS_LABEL, fmtPct } from '../lib/format'

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <Group justify="space-between" align="flex-end" mb="lg" wrap="wrap" gap="sm">
      <div>
        <Title order={2}>{title}</Title>
        {subtitle && <Text c="dimmed" size="sm" mt={4}>{subtitle}</Text>}
      </div>
      {actions && <Group gap="sm">{actions}</Group>}
    </Group>
  )
}

export function LoadingBlock({ h = 200 }: { h?: number }) {
  return <Center h={h}><Loader size="sm" /></Center>
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Veri yüklenemedi">
      <Stack gap="xs" align="flex-start">
        <Text size="sm">{message}</Text>
        {onRetry && <Button size="xs" variant="light" color="red" onClick={onRetry}>Tekrar dene</Button>}
      </Stack>
    </Alert>
  )
}

export function StatCard({ label, value, unit, icon, hint, change, onClick }: {
  label: string
  value: string
  unit?: string
  icon: ReactNode
  hint?: ReactNode
  change?: number | null
  onClick?: () => void
}) {
  return (
    <Paper
      withBorder p="md" radius="md" onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
      role={onClick ? 'button' : undefined}
    >
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <div>
          <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{label}</Text>
          <Group gap={6} align="baseline" mt={6} wrap="nowrap">
            <Text fz={26} fw={700} lh={1}>{value}</Text>
            {unit && <Text size="sm" c="dimmed">{unit}</Text>}
          </Group>
        </div>
        <ThemeIcon variant="light" size={38} radius="md">{icon}</ThemeIcon>
      </Group>
      {(hint || change != null) && (
        <Group gap={6} mt="sm" wrap="nowrap">
          {change != null && (
            <Text size="sm" fw={600} c={change >= 0 ? 'teal' : 'red'} span style={{ display: 'inline-flex', alignItems: 'center' }}>
              {change >= 0 ? <IconArrowUpRight size={16} /> : <IconArrowDownRight size={16} />}
              {fmtPct(change)}
            </Text>
          )}
          {hint && <Text size="xs" c="dimmed">{hint}</Text>}
        </Group>
      )}
    </Paper>
  )
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge color={PRIORITY_COLOR[priority]} variant={priority === 'Critical' ? 'filled' : 'light'}>{PRIORITY_LABEL[priority]}</Badge>
}

export function StatusBadge({ status }: { status: MaintenanceStatus }) {
  return <Badge color={STATUS_COLOR[status]} variant="dot">{STATUS_LABEL[status]}</Badge>
}

export function SourceBadge({ source }: { source: MaintenanceSource }) {
  return source === 'Anomaly'
    ? <Badge color="grape" variant="light" leftSection={<IconRadar size={12} />}>{SOURCE_LABEL[source]}</Badge>
    : <Badge color="gray" variant="outline">{SOURCE_LABEL[source]}</Badge>
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <Center py="xl">
      <Stack gap={4} align="center">
        <Text fw={600}>{title}</Text>
        {description && <Text size="sm" c="dimmed">{description}</Text>}
      </Stack>
    </Center>
  )
}
