import { useEffect, useState } from 'react'
import { AppShell, Burger, Center, Group, Image, Loader, NavLink, Title, Button, Switch, useComputedColorScheme, useMantineColorScheme } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { getMe, logout } from './API/api.js'
import UserMenu from './components/userMenu.jsx'

const links = [
  { label: 'Home', to: '/' },
  { label: 'Competitions', to: '/competitions'},
  { label: 'Parties', to: '/parties'},
  { label: 'Hunting Sessions', to: './sessions'},
  { label: 'Animal Detector', to: './ai'},
]

const ADMIN_PAGE = '/admin'

function ColorSchemeToggle() {
  const { setColorScheme } = useMantineColorScheme()
  const computed = useComputedColorScheme('light', { getInitialValueInEffect: true })

  return (
    <Switch
      size="xl"
      onLabel="Dark"
      offLabel="Light"
      aria-label="Dark mode"
      checked={computed === 'dark'}
      onChange={(e) => setColorScheme(e.currentTarget.checked ? 'dark' : 'light')}
    />
  )
}

export default function App() {
  const [opened, { toggle, close }] = useDisclosure()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const [user, setUser] = useState(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    let ignore = false

    getMe()
      .then((data) => { if (!ignore) setUser(data.content.user) })
      .catch(() => { })
      .finally(() => { if (!ignore) setChecked(true) })

    return () => { ignore = true }
  }, [])

  async function handleLogout() {
    try {
      await logout()
    } finally {
      setUser(null)
      navigate('/login', { replace: true })
    }
  }

  const isAdmin = user?.role === 'admin'

  if (checked && isAdmin && pathname !== ADMIN_PAGE) {
    return <Navigate to={ADMIN_PAGE} replace />
  }

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={isAdmin ? undefined : { width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group>
            {!isAdmin && <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" />}
            <Group gap="xs" wrap="nowrap">
              <Image src="/icon.svg" alt="" w={32} h={32} />
              <Title order={4}>HuntCredible</Title>
            </Group>
          </Group>
          <Group gap="sm">
            <ColorSchemeToggle />
            {checked && (user
              ? <UserMenu user={user} onLogout={handleLogout} showProfile={!isAdmin} />
              : (
                <Button component={Link} to="/login" variant="default">
                  Login
                </Button>
              ))}
          </Group>
        </Group>
      </AppShell.Header>

      {!isAdmin && (
        <AppShell.Navbar p="md">
          {links.map((link) => (
            <NavLink
              key={link.to}
              label={link.label}
              component={Link}
              to={link.to}
              onClick={close}
            />
          ))}
        </AppShell.Navbar>
      )}

      <AppShell.Main>
        {checked ? <Outlet /> : <Center mih="50vh"><Loader /></Center>}
      </AppShell.Main>
    </AppShell>
  )
}
