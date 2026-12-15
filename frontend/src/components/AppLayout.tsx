import {
  ActionIcon, AppShell, Avatar, Badge, Burger, Group, Menu, NavLink, Text, ThemeIcon, Tooltip, UnstyledButton,
  useComputedColorScheme, useMantineColorScheme,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconChevronDown, IconDroplet, IconGauge, IconLogout, IconMoon, IconBarrel, IconSun, IconTool } from '@tabler/icons-react'
import { NavLink as RouterLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { ROLE_LABEL } from '../lib/format'

const NAV = [
  { to: '/', label: 'Genel bakış', icon: IconGauge, exact: true },
  { to: '/wells', label: 'Kuyular', icon: IconBarrel },
  { to: '/maintenance', label: 'Bakım talepleri', icon: IconTool },
]

export function AppLayout() {
  const [opened, { toggle, close }] = useDisclosure()
  const { session, logout } = useAuth()
  const { pathname } = useLocation()
  const { setColorScheme } = useMantineColorScheme()
  const scheme = useComputedColorScheme('light')

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding="lg"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Menüyü aç" />
            <ThemeIcon size={34} radius="md" variant="gradient" gradient={{ from: 'blue.7', to: 'cyan.5' }}>
              <IconDroplet size={20} />
            </ThemeIcon>
            <div>
              <Text fw={700} lh={1.1}>Kuyu Takip</Text>
              <Text size="xs" c="dimmed" lh={1.1} visibleFrom="xs">Üretim ve bakım yönetimi</Text>
            </div>
          </Group>

          <Group gap="xs" wrap="nowrap">
            <Tooltip label={scheme === 'dark' ? 'Açık tema' : 'Koyu tema'}>
              <ActionIcon
                variant="default" size="lg" aria-label="Temayı değiştir"
                onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}
              >
                {scheme === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
              </ActionIcon>
            </Tooltip>
            {session && (
              <Menu position="bottom-end" width={200}>
                <Menu.Target>
                  <UnstyledButton aria-label="Kullanıcı menüsü">
                    <Group gap={8} wrap="nowrap">
                      <Avatar color="blue" radius="xl" size={32}>{session.username[0].toUpperCase()}</Avatar>
                      <div style={{ lineHeight: 1 }}>
                        <Text size="sm" fw={600}>{session.username}</Text>
                        <Text size="xs" c="dimmed">{ROLE_LABEL[session.role]}</Text>
                      </div>
                      <IconChevronDown size={14} />
                    </Group>
                  </UnstyledButton>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>
                    Rol: <Badge size="xs" variant="light">{ROLE_LABEL[session.role]}</Badge>
                  </Menu.Label>
                  <Menu.Item color="red" leftSection={<IconLogout size={16} />} onClick={logout}>
                    Çıkış yap
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            )}
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm">
        {NAV.map((item) => {
          const active = item.exact ? pathname === item.to : pathname.startsWith(item.to)
          return (
            <NavLink
              key={item.to}
              component={RouterLink}
              to={item.to}
              label={item.label}
              leftSection={<item.icon size={18} stroke={1.6} />}
              active={active}
              onClick={close}
              variant="light"
              style={{ borderRadius: 8 }}
              mb={4}
            />
          )
        })}
      </AppShell.Navbar>

      <AppShell.Main bg="var(--mantine-color-body)">
        <Outlet />
      </AppShell.Main>
    </AppShell>
  )
}
