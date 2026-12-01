import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  Alert, Avatar, Badge, Button, Card, Center, Group, Loader, Modal,
  Paper, SimpleGrid, Stack, Text, Title, UnstyledButton,
} from '@mantine/core'
import { deleteAccount, errorMessage, getMe, getMyCompetitions } from '../API/api.js'

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : ''

const formatDay = (iso) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''

function entryBadge(entry) {
  if (entry.won) return { color: 'green', label: `Won · ${entry.pointsAwarded} pts` }
  if (!entry.ended) return { color: 'yellow', label: 'In progress' }
  return { color: 'gray', label: 'Entered' }
}

const initials = (name = '') =>
  name.split(' ').filter(Boolean).map((n) => n[0]).join('').toUpperCase()

function Empty({ children }) {
  return <Text size="sm" c="dimmed">{children}</Text>
}

export default function Profile() {
  const navigate = useNavigate()
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [entries, setEntries] = useState([])
  const [entriesError, setEntriesError] = useState('')

  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  function openDelete() {
    setDeleteError('')
    setDeleteOpen(true)
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteAccount()
      navigate('/login', { replace: true })
    } catch (err) {
      setDeleteError(errorMessage(err, 'Could not delete your account'))
      setDeleting(false)
    }
  }

  useEffect(() => {
    let ignore = false
    setLoading(true)
    setError('')

    getMe()
    .then((data) => { if (!ignore) setProfile(data.content.user) })
    .catch((err) => { if (!ignore) setError(err.response?.data?.content?.message || 'Could not load profile') })
    .finally(() => { if (!ignore) setLoading(false) })

    getMyCompetitions()
    .then((list) => { if (!ignore) setEntries(list) })
    .catch((err) => { if (!ignore) setEntriesError(errorMessage(err, 'Could not load your competitions')) })

    return () => {
      ignore = true
    }
  }, [])

  if (loading) {
    return (
      <Center mih="50vh">
        <Loader />
      </Center>
    )
  }

  if (error) {
    return (
      <Alert color="red" variant="light" maw={800} mx="auto">
        {error}
      </Alert>
    )
  }

  const {
    firstName = '', lastName = '', handle, location, bio, createdAt, } = profile
    const name = `${firstName} ${lastName}`.trim()
    const joinedAt = createdAt

  const stats = [
    { label: 'Competitions won', value: entries.filter((e) => e.won).length },
    { label: 'Competitions entered', value: new Set(entries.map((e) => String(e.competitionId))).size },
  ]

  return (
    <Stack maw={800} mx="auto">
      <Card withBorder padding="lg">
        <Group justify="space-between" align="flex-start">
          <Group>
            <Avatar size={80} radius="xl" color="initials" name={name}>
              {initials(name)}
            </Avatar>
            <div>
              <Title order={3}>{name}</Title>
              {handle && <Text c="dimmed">@{handle}</Text>}
              <Text size="sm" c="dimmed">
                {[location, joinedAt && `Joined ${formatDate(joinedAt)}`].filter(Boolean).join(' · ')}
              </Text>
            </div>
          </Group>
          <Button color="red" variant="light" onClick={openDelete}>Delete account</Button>
        </Group>

        {bio && <Text mt="md">{bio}</Text>}
      </Card>

      <SimpleGrid cols={2}>
        {stats.map(({ label, value }) => (
          <Paper key={label} withBorder p="md" ta="center">
            <Text fw={700} size="xl">{value}</Text>
            <Text size="sm" c="dimmed">{label}</Text>
          </Paper>
        ))}
      </SimpleGrid>

      <Title order={4} mt="sm">Competitions</Title>
      <Stack gap="sm">
        {entriesError && <Alert color="red" variant="light">{entriesError}</Alert>}
        {!entriesError && entries.length === 0 && <Empty>No competitions entered yet.</Empty>}
        {entries.map((entry) => {
          const badge = entryBadge(entry)
          const row = (
            <Paper withBorder p="md">
              <Group justify="space-between" wrap="nowrap">
                <div style={{ minWidth: 0 }}>
                  <Text fw={500} truncate>{entry.title}</Text>
                  <Text size="sm" c="dimmed">
                    {entry.voteCount} {entry.voteCount === 1 ? 'vote' : 'votes'} · entered {formatDay(entry.submittedAt)}
                  </Text>
                </div>
                <Badge color={badge.color} variant="light" style={{ flexShrink: 0 }}>{badge.label}</Badge>
              </Group>
            </Paper>
          )
          return entry.ended
            ? <div key={entry.submissionId}>{row}</div>
            : (
              <UnstyledButton key={entry.submissionId} component={Link} to={`/competitions/${entry.competitionId}`}>
                {row}
              </UnstyledButton>
            )
        })}
      </Stack>

      <Modal
        opened={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Delete account"
        centered
      >
        <Stack>
          <Text size="sm">
            This permanently deletes your account, and all information tied to your account. 
            If you own a party, ownership will be transferred the next longest standing member. This can't be undone.
          </Text>
          {deleteError && <Alert color="red" variant="light">{deleteError}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteOpen(false)} disabled={deleting}>Cancel</Button>
            <Button color="red" loading={deleting} onClick={handleDelete}>Confirm</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}