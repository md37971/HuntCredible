import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  Alert, Anchor, Badge, Button, Card, Center, Group, Loader, Paper, SimpleGrid, Stack, Text, Title,
} from '@mantine/core'
import { errorMessage, getActiveSession, getCompetitions, getMe, getParties } from '../API/api.js'
import { categoryOf, timeLabel } from '../data/competition.js'

const SHOW_COMPETITIONS = 3

function RegulationsNotice() {
  return (
    <Alert variant="light" color="blue" title="New to hunting in Arkansas?" w="100%">
      Visit{' '}
      <Anchor href="https://www.agfc.com" target="_blank" rel="noopener noreferrer">agfc.com</Anchor>
      {' '}to view hunting regulations for the current season.
    </Alert>
  )
}

const elapsed = (iso, now) => {
  const mins = Math.max(0, Math.floor((now - new Date(iso)) / 60000))
  const h = Math.floor(mins / 60)
  return h ? `${h}h ${mins % 60}m` : `${mins}m`
}

export default function Home() {
  const [me, setMe] = useState(null)
  const [loggedOut, setLoggedOut] = useState(false)
  const [loading, setLoading] = useState(true)
  const [now, setNow] = useState(() => Date.now())

  const [hunts, setHunts] = useState([])
  const [huntsError, setHuntsError] = useState('')
  const [competitions, setCompetitions] = useState([])
  const [competitionsError, setCompetitionsError] = useState('')

  useEffect(() => {
    let ignore = false

    async function loadHunts() {
      const parties = await getParties()
      const results = await Promise.allSettled(parties.map((p) => getActiveSession(p._id)))
      return parties
        .map((party, i) => ({ party, session: results[i].status === 'fulfilled' ? results[i].value : null }))
        .filter((row) => row.session)
    }

    async function load() {
      let user
      try {
        user = (await getMe()).content.user
      } catch (err) {
        if (!ignore && err.response?.status === 401) setLoggedOut(true)
        else if (!ignore) setHuntsError(errorMessage(err, 'Could not load your account'))
        return
      }
      if (ignore) return
      setMe(user)

      const [huntsResult, competitionsResult] = await Promise.allSettled([loadHunts(), getCompetitions()])
      if (ignore) return

      if (huntsResult.status === 'fulfilled') setHunts(huntsResult.value)
      else setHuntsError(errorMessage(huntsResult.reason, 'Could not load your hunting sessions'))

      if (competitionsResult.status === 'fulfilled') {
        setCompetitions(
          [...competitionsResult.value]
            .sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
            .slice(0, SHOW_COMPETITIONS),
        )
      } else {
        setCompetitionsError(errorMessage(competitionsResult.reason, 'Could not load competitions'))
      }
    }

    load().finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])

  if (loading) {
    return <Center mih="50vh"><Loader /></Center>
  }

  if (loggedOut) {
    return (
      <Stack maw={900} align="flex-start">
        <Title order={2}>Welcome to HuntCredible</Title>
        <Text c="dimmed">Hunt with your party, share locations on the map, and enter photo competitions.</Text>
        <Button component={Link} to="/login">Log in to get started</Button>
        <RegulationsNotice />
      </Stack>
    )
  }

  return (
    <Stack mx={"auto"} gap="xl">
      <Title order={2}>{me?.firstName ? `Welcome back, ${me.firstName}` : 'Welcome back'}</Title>

      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={4}>Parties Hunting Now</Title>
          <Anchor component={Link} to="/sessions" size="sm">All sessions</Anchor>
        </Group>

        {huntsError && <Alert color="red" variant="light">{huntsError}</Alert>}

        {!huntsError && hunts.length === 0 && (
          <Paper withBorder p="md">
            <Text c="dimmed" size="sm">
              None of your parties are hunting right now.{' '}
              <Anchor component={Link} to="/sessions">Start a session</Anchor>
            </Text>
          </Paper>
        )}

        {hunts.map(({ party, session }) => {
          const hunters = session.participants?.length ?? 0
          return (
            <Paper key={party._id} withBorder p="md">
              <Group justify="space-between" wrap="nowrap">
                <div style={{ minWidth: 0 }}>
                  <Group gap="xs">
                    <Text fw={500} truncate>{party.name}</Text>
                    <Badge color="red" variant="dot">Live · {elapsed(session.startedAt, now)}</Badge>
                  </Group>
                  {hunters > 0 && (
                    <Text size="sm" c="dimmed">{hunters} {hunters === 1 ? 'hunter' : 'hunters'} in the session</Text>
                  )}
                </div>
                <Button component={Link} to={`/sessions/${party._id}/${session._id}`} style={{ flexShrink: 0 }}>
                  Join
                </Button>
              </Group>
            </Paper>
          )
        })}
      </Stack>

      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={4}>Open Competitions</Title>
          <Anchor component={Link} to="/competitions" size="sm">All competitions</Anchor>
        </Group>

        {competitionsError && <Alert color="red" variant="light">{competitionsError}</Alert>}

        {!competitionsError && competitions.length === 0 && (
          <Paper withBorder p="md">
            <Text c="dimmed" size="sm">No competitions are open right now.</Text>
          </Paper>
        )}

        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          {competitions.map((c) => {
            const category = categoryOf(c)
            return (
              <Card
                key={c._id}
                component={Link}
                to={`/competitions/${c._id}`}
                withBorder
                padding="md"
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <Group justify="space-between" gap="xs" wrap="nowrap">
                  <Badge color={category.color} variant="light">{category.label}</Badge>
                  {c.pointsReward != null && <Badge variant="default">{c.pointsReward} pts</Badge>}
                </Group>
                <Text fw={600} lineClamp={1} mt="sm">{c.title}</Text>
                <Text size="sm" c="dimmed" mt={4}>{timeLabel(c, now)}</Text>
              </Card>
            )
          })}
        </SimpleGrid>
      </Stack>

      <RegulationsNotice />
    </Stack>
  )
}
