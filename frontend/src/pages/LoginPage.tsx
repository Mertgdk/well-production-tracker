import { Alert, Anchor, Box, Button, Center, Divider, Group, Paper, PasswordInput, SimpleGrid, Stack, Text, TextInput, ThemeIcon, Title } from '@mantine/core'
import { IconAlertCircle, IconDroplet } from '@tabler/icons-react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { getErrorMessage } from '../lib/errors'

// Örnek veriyle gelen demo hesapları (backend DbSeeder). Denemeyi kolaylaştırmak için gösterilir.
const DEMO = [
  { username: 'admin', password: 'Admin123!', label: 'Yönetici' },
  { username: 'engineer', password: 'Engineer123!', label: 'Mühendis' },
  { username: 'tech', password: 'Tech123!', label: 'Teknisyen' },
]

export function LoginPage() {
  const { session, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (session) return <Navigate to={from} replace />

  async function submit(u = username, p = password) {
    if (!u || !p) {
      setError('Kullanıcı adı ve şifre gerekli.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await login(u, p)
      navigate(from, { replace: true })
    } catch (e) {
      setError(e && typeof e === 'object' && 'response' in e && (e as { response?: { status?: number } }).response?.status === 401
        ? 'Kullanıcı adı veya şifre hatalı.'
        : getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Center mih="100vh" p="md" bg="var(--mantine-color-default-hover)">
      <Box w="100%" maw={420}>
        <Stack align="center" gap={6} mb="lg">
          <ThemeIcon size={52} radius="md" variant="gradient" gradient={{ from: 'blue.7', to: 'cyan.5' }}>
            <IconDroplet size={30} />
          </ThemeIcon>
          <Title order={2} ta="center">Kuyu Üretim ve Bakım Takip</Title>
          <Text c="dimmed" size="sm" ta="center">Üretim izleme, Arps tahmini, anomali tespiti ve bakım rotası</Text>
        </Stack>

        <Paper withBorder shadow="sm" p="xl" radius="md">
          <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
            <Stack>
              {error && <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />}>{error}</Alert>}
              <TextInput
                label="Kullanıcı adı" placeholder="ör. engineer" autoComplete="username" autoFocus
                value={username} onChange={(e) => setUsername(e.currentTarget.value)}
              />
              <PasswordInput
                label="Şifre" placeholder="Şifreniz" autoComplete="current-password"
                value={password} onChange={(e) => setPassword(e.currentTarget.value)}
              />
              <Button type="submit" fullWidth loading={busy} mt="xs">Giriş yap</Button>
            </Stack>
          </form>

          <Divider my="lg" label="Demo hesaplarıyla dene" labelPosition="center" />
          <SimpleGrid cols={3} spacing="xs">
            {DEMO.map((d) => (
              <Button
                key={d.username} variant="light" size="xs" disabled={busy}
                onClick={() => { setUsername(d.username); setPassword(d.password); void submit(d.username, d.password) }}
              >
                {d.label}
              </Button>
            ))}
          </SimpleGrid>
          <Group justify="center" mt="md">
            <Text size="xs" c="dimmed">
              API belgeleri: <Anchor href="/swagger" target="_blank" size="xs">Swagger</Anchor>
            </Text>
          </Group>
        </Paper>
      </Box>
    </Center>
  )
}
