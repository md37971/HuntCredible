import { useEffect, useState } from 'react'
import {
  Alert, Avatar, Badge, Button, Card, Center, Group, Image, Loader, Modal, NumberInput,
  Paper, Select, SimpleGrid, Stack, Tabs, Text, Textarea, TextInput, Title, UnstyledButton,
} from '@mantine/core'
import {
  createCompetition, deleteEntry, dismissReports, endCompetition, errorMessage, getCompetitions,
  getMe, getReportedEntries,
} from '../API/api.js'
import { CATEGORIES, categoryOf, timeLabel } from '../data/competition.js'

const DAY = 24 * 60 * 60 * 1000
const CATEGORY_OPTIONS = Object.entries(CATEGORIES).map(([value, { label }]) => ({ value, label }))

const toLocalInput = (date) => {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return d.toISOString().slice(0, 16)
}

const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

const emptyForm = () => ({
  title: '',
  category: 'wildlife',
  targetAnimal: '',
  description: '',
  startDate: toLocalInput(new Date()),
  endDate: toLocalInput(new Date(Date.now() + 7 * DAY)),
  pointsReward: 50,
})

const fullName = (u) => `${u?.firstName ?? ''} ${u?.lastName ?? ''}`.trim() || 'Unknown user'
const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''

const STATUS_COLORS = { pending: 'yellow', needs_review: 'yellow', approved: 'green', rejected: 'red' }

export default function Admin() {
  const [me, setMe] = useState(null)
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [viewing, setViewing] = useState(null) 
  const [confirm, setConfirm] = useState(null) 
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let ignore = false

    async function load() {
      const meRes = await getMe()
      const user = meRes.content.user
      if (ignore) return
      setMe(user)
      if (user.role !== 'admin') return
      const list = await getReportedEntries()
      if (!ignore) setEntries(list)
    }

    load()
      .catch((err) => { if (!ignore) setError(errorMessage(err, 'Could not load reports')) })
      .finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [])

  async function runConfirm() {
    const { entry, action } = confirm
    setBusy(true)
    setActionError('')
    try {
      if (action === 'delete') await deleteEntry(entry.competitionId, entry._id)
      else await dismissReports(entry._id)
      setEntries((list) => list.filter((e) => e._id !== entry._id))
      setConfirm(null)
    } catch (err) {
      setActionError(errorMessage(err, 'Something went wrong'))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <Center mih="50vh"><Loader /></Center>
  }

  if (error) {
    return <Alert color="red" variant="light" maw={900} mx="auto">{error}</Alert>
  }

  if (me?.role !== 'admin') {
    return (
      <Alert color="gray" variant="light" maw={900} mx="auto" title="Admins only">
        You don't have access to this page.
      </Alert>
    )
  }

  return (
    <Stack maw={900} mx="auto">
      <Title order={2}>Admin</Title>

      <Tabs defaultValue="reports" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="reports">
            Reported entries{entries.length > 0 && ` (${entries.length})`}
          </Tabs.Tab>
          <Tabs.Tab value="competitions">Competitions</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="reports" pt="md">
          <Stack>
            {entries.length === 0 && (
              <Paper withBorder p="xl">
                <Text c="dimmed" ta="center">No reported entries right now.</Text>
              </Paper>
            )}

            {entries.map((entry) => (
              <Card key={entry._id} withBorder padding="md">
                <Group align="flex-start" wrap="nowrap" gap="md">
                  <UnstyledButton onClick={() => setViewing(entry)} aria-label="View full size" style={{ flexShrink: 0 }}>
                    {entry.imageUrl ? (
                      <Image src={entry.imageUrl} alt="Reported entry" w={120} h={90} radius="sm" fit="cover" />
                    ) : (
                      <Center w={120} h={90} bg="var(--mantine-color-default-hover)" style={{ borderRadius: 4 }}>
                        <Text size="xs" c="dimmed">No photo</Text>
                      </Center>
                    )}
                  </UnstyledButton>

                  <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
                    <Group gap="xs">
                      <Badge color="red" variant="filled">
                        {entry.reportCount} {entry.reportCount === 1 ? 'report' : 'reports'}
                      </Badge>
                      {entry.status && (
                        <Badge color={STATUS_COLORS[entry.status] ?? 'gray'} variant="light">{entry.status}</Badge>
                      )}
                    </Group>
                    <Text fw={600} truncate>
                      {fullName(entry.user)}
                      {entry.user?.email && <Text span c="dimmed" fw={400} size="sm"> · {entry.user.email}</Text>}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {entry.competition?.title ?? 'Deleted competition'}
                      {' · submitted '}{formatDate(entry.submittedAt)}
                    </Text>
                  </Stack>
                </Group>

                <Stack gap="xs" mt="md">
                  {entry.reports.map((report, i) => (
                    <Paper key={`${report.userId}-${i}`} withBorder p="sm" bg="var(--mantine-color-default-hover)">
                      <Group gap="xs" wrap="nowrap" align="flex-start">
                        <Avatar size="sm" radius="xl" color="initials" name={fullName(report.user)} />
                        <div style={{ minWidth: 0 }}>
                          <Text size="sm" fw={500}>
                            {fullName(report.user)}
                            <Text span size="xs" c="dimmed"> · {formatDate(report.createdAt)}</Text>
                          </Text>
                          <Text size="sm" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{report.reason}</Text>
                        </div>
                      </Group>
                    </Paper>
                  ))}
          </Stack>

          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => { setActionError(''); setConfirm({ entry, action: 'dismiss' }) }}>
              Dismiss reports
            </Button>
            <Button color="red" variant="light" onClick={() => { setActionError(''); setConfirm({ entry, action: 'delete' }) }}>
              Delete entry
            </Button>
          </Group>
        </Card>
      ))}
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="competitions" pt="md">
          <CompetitionsAdmin />
        </Tabs.Panel>
      </Tabs>

      <Modal opened={!!viewing} onClose={() => setViewing(null)} title={viewing ? fullName(viewing.user) : ''} size="xl" centered>
        {viewing?.imageUrl && <Image src={viewing.imageUrl} alt="Reported entry" radius="md" mah="70vh" fit="contain" />}
      </Modal>

      <Modal
        opened={!!confirm}
        onClose={() => !busy && setConfirm(null)}
        title={confirm?.action === 'delete' ? 'Delete entry' : 'Dismiss reports'}
        centered
      >
        <Stack>
          <Text size="sm">
            {confirm?.action === 'delete'
              ? `Delete ${fullName(confirm?.entry.user)}'s entry? It's removed from the competition for good.`
              : `Clear the reports on ${fullName(confirm?.entry.user)}'s entry? The entry stays in the competition.`}
          </Text>
          {actionError && <Alert color="red" variant="light">{actionError}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
            <Button color={confirm?.action === 'delete' ? 'red' : undefined} loading={busy} onClick={runConfirm}>
              {confirm?.action === 'delete' ? 'Delete entry' : 'Dismiss reports'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}

function CompetitionsAdmin() {
  const [competitions, setCompetitions] = useState([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [created, setCreated] = useState('')

  const [ending, setEnding] = useState(null)
  const [endBusy, setEndBusy] = useState(false)
  const [endError, setEndError] = useState('')

  useEffect(() => {
    let ignore = false
    getCompetitions()
      .then((list) => { if (!ignore) setCompetitions(list) })
      .catch((err) => { if (!ignore) setListError(errorMessage(err, 'Could not load competitions')) })
      .finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [])

  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }))
  const setFromEvent = (field) => (e) => set(field)(e.currentTarget.value)

  async function handleCreate(e) {
    e.preventDefault()
    setFormError('')
    setCreated('')

    const start = new Date(form.startDate)
    const end = new Date(form.endDate)
    if (!(end > start)) {
      setFormError('The end date must be after the start date.')
      return
    }

    setSaving(true)
    try {
      const title = form.title.trim()
      const competition = await createCompetition({
        seedKey: `${slugify(title) || 'competition'}-${Date.now().toString(36)}`,
        title,
        category: form.category,
        targetAnimal: form.targetAnimal.trim().toLowerCase() || null,
        description: form.description.trim(),
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        maxEntriesPerUser: 1,
        pointsReward: Number(form.pointsReward),
      })
      if (start <= new Date()) {
        setCompetitions((list) => [competition, ...list])
        setCreated(`"${title}" is open now.`)
      } else {
        setCreated(`"${title}" is scheduled. It opens ${start.toLocaleString()}.`)
      }
      setForm(emptyForm())
    } catch (err) {
      setFormError(errorMessage(err, 'Could not create the competition'))
    } finally {
      setSaving(false)
    }
  }

  async function handleEnd() {
    setEndBusy(true)
    setEndError('')
    try {
      await endCompetition(ending._id)
      setCompetitions((list) => list.filter((c) => c._id !== ending._id))
      setEnding(null)
    } catch (err) {
      setEndError(errorMessage(err, 'Could not end the competition'))
    } finally {
      setEndBusy(false)
    }
  }

  const sorted = [...competitions].sort((a, b) => new Date(a.endDate) - new Date(b.endDate))

  return (
    <Stack gap="xl">
      <Paper withBorder p="lg">
        <form onSubmit={handleCreate}>
          <Stack>
            <Title order={4}>New competition</Title>

            <TextInput label="Title" required maxLength={80} value={form.title} onChange={setFromEvent('title')} />

            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select
                label="Category"
                required
                allowDeselect={false}
                data={CATEGORY_OPTIONS}
                value={form.category}
                onChange={set('category')}
              />
              <TextInput
                label="Target animal"
                placeholder="Optional, e.g. deer"
                value={form.targetAnimal}
                onChange={setFromEvent('targetAnimal')}
              />
            </SimpleGrid>

            <Textarea
              label="Description"
              required
              autosize
              minRows={2}
              maxLength={500}
              value={form.description}
              onChange={setFromEvent('description')}
            />

            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="Starts"
                type="datetime-local"
                required
                value={form.startDate}
                onChange={setFromEvent('startDate')}
              />
              <TextInput
                label="Ends"
                type="datetime-local"
                required
                value={form.endDate}
                onChange={setFromEvent('endDate')}
              />
            </SimpleGrid>

            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <NumberInput
                label="Points for the winner"
                required
                min={0}
                allowDecimal={false}
                value={form.pointsReward}
                onChange={set('pointsReward')}
              />
            </SimpleGrid>

            {formError && <Alert color="red" variant="light">{formError}</Alert>}
            {created && <Alert color="green" variant="light">{created}</Alert>}

            <Group justify="flex-end">
              <Button
                type="submit"
                loading={saving}
                disabled={!form.title.trim() || !form.description.trim() || form.pointsReward === ''}
              >
                Create competition
              </Button>
            </Group>
          </Stack>
        </form>
      </Paper>

      <Stack gap="sm">
        <Title order={4}>Open competitions</Title>

        {loading && <Center py="md"><Loader size="sm" /></Center>}
        {listError && <Alert color="red" variant="light">{listError}</Alert>}
        {!loading && !listError && sorted.length === 0 && (
          <Text size="sm" c="dimmed">No competitions are open right now.</Text>
        )}

        {sorted.map((c) => {
          const category = categoryOf(c)
          return (
            <Paper key={c._id} withBorder p="md">
              <Group justify="space-between" wrap="nowrap">
                <div style={{ minWidth: 0 }}>
                  <Group gap="xs">
                    <Text fw={500} truncate>{c.title}</Text>
                    <Badge color={category.color} variant="light">{category.label}</Badge>
                  </Group>
                  <Text size="sm" c="dimmed">
                    {timeLabel(c)}{c.pointsReward != null && ` · ${c.pointsReward} pts`}
                  </Text>
                </div>
                <Button
                  color="red"
                  variant="light"
                  style={{ flexShrink: 0 }}
                  onClick={() => { setEndError(''); setEnding(c) }}
                >
                  End now
                </Button>
              </Group>
            </Paper>
          )
        })}
      </Stack>

      <Modal opened={!!ending} onClose={() => !endBusy && setEnding(null)} title="End competition" centered>
        <Stack>
          <Text size="sm">
            End "{ending?.title}" now? Entries close, and the entry with the most votes wins its points right away.
          </Text>
          {endError && <Alert color="red" variant="light">{endError}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setEnding(null)} disabled={endBusy}>Cancel</Button>
            <Button color="red" loading={endBusy} onClick={handleEnd}>End now</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
