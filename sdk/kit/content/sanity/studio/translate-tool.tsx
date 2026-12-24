import { Box, Button, Card, Container, Flex, Heading, Stack, Text, TextInput } from '@sanity/ui'
import { useCallback, useEffect, useState } from 'react'
import { useClient, useWorkspaceSchemaId } from 'sanity'
import { IntentLink } from 'sanity/router'
import type { State } from '../copy.ts'
import { languages } from '../languages.ts'
import {
  apiVersion,
  type Doc,
  type Job,
  publish,
  readJobs,
  readSettings,
  readSharedGaps,
  readyDrafts,
  reserve,
  translate,
  translateShared,
} from './translate.ts'

const labels: Record<State, string> = {
  missing: 'Not translated',
  copy: 'Copy of the source',
  stale: 'Source changed',
  edited: 'Edited by hand',
  current: 'Up to date',
}
const waiting: State[] = ['missing', 'copy', 'stale']
/** Above this many requests the editor types the number, so a slip does not spend the credits. */
const large = 50

/** The Translations screen: the whole site at once. */
export function TranslateTool() {
  const client = useClient({ apiVersion })
  const schemaId = useWorkspaceSchemaId()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [shared, setShared] = useState<Awaited<ReturnType<typeof readSharedGaps>>>([])
  const [ready, setReady] = useState<Doc[]>([])
  const [perRun, setPerRun] = useState(25)
  const [typed, setTyped] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [nextJobs, nextShared, nextReady, settings] = await Promise.all([
      readJobs(client),
      readSharedGaps(client),
      readyDrafts(client),
      readSettings(client),
    ])
    setJobs(nextJobs)
    setShared(nextShared)
    setReady(nextReady)
    setPerRun(settings.perRun)
  }, [client])
  useEffect(() => {
    load().catch((error: Error) => setStatus(error.message))
  }, [load])

  const open = (jobs ?? []).filter((job) => waiting.includes(job.state))
  const total = open.length + shared.length
  const count = Math.min(total, perRun)

  async function act(work: () => Promise<string>) {
    setBusy(true)
    try {
      setStatus(await work())
    } catch (error) {
      setStatus((error as Error).message)
    } finally {
      setBusy(false)
      setTyped('')
      await load().catch(() => undefined)
    }
  }

  const translateAll = () =>
    act(async () => {
      const settings = await readSettings(client)
      await reserve(client, count, settings.perDay)
      const tasks = [
        ...open.map((job) => async () => {
          const kept = await translate(client, schemaId, job, settings)
          return kept.map((place) => `${job.source.title ?? job.source.name}: ${place}`)
        }),
        ...shared.map((gap) => async () => {
          await translateShared(client, gap, settings)
          return []
        }),
      ].slice(0, count)
      const kept: string[] = []
      const failed: string[] = []
      for (const [index, task] of tasks.entries()) {
        setStatus(`Translating ${index + 1} of ${tasks.length}`)
        try {
          kept.push(...(await task()))
        } catch (error) {
          failed.push((error as Error).message)
        }
      }
      return [
        `${tasks.length - failed.length} drafts saved.`,
        kept.length ? `Still in the source language: ${kept.join('; ')}.` : '',
        failed.length ? `${failed.length} failed: ${failed[0]}` : '',
      ].join(' ')
    })

  if (languages.length === 1)
    return (
      <Box padding={5}>
        <Text>The site has one language. Add another with “npm run language -- add”.</Text>
      </Box>
    )
  return (
    <Container width={2} padding={5}>
      <Stack gap={5}>
        <Heading as="h1">Translations</Heading>
        <Text muted>
          Each request uses AI credits of your Sanity organization. Translations are saved as drafts, and text that
          someone edited by hand is left alone.
        </Text>
        <Flex gap={3} align="center" wrap="wrap">
          {count > large && (
            <TextInput
              aria-label={`Type ${count} to confirm`}
              placeholder={`Type ${count} to confirm`}
              value={typed}
              onChange={(event) => setTyped(event.currentTarget.value)}
            />
          )}
          <Button
            tone="primary"
            text={`Translate ${count}${count < total ? ` of ${total}` : ''}`}
            disabled={busy || !count || (count > large && typed !== String(count))}
            onClick={() => void translateAll()}
          />
          <Button
            mode="ghost"
            text={`Publish ${ready.length} AI drafts`}
            disabled={busy || !ready.length}
            onClick={() =>
              void act(async () => {
                await publish(client, ready)
                return `${ready.length} drafts published.`
              })
            }
          />
        </Flex>
        <Text role="status">{jobs ? status : 'Loading…'}</Text>
        <Card border radius={2}>
          {(jobs ?? []).map(({ source, language, state, existing }) => (
            <Card
              key={source._id + language}
              padding={3}
              borderBottom
              tone={state === 'current' ? 'default' : 'transparent'}
            >
              <Flex justify="space-between" gap={4}>
                <Text>
                  <IntentLink intent="edit" params={{ id: (existing ?? source)._id, type: source._type }}>
                    {source.title ?? source.name}
                  </IntentLink>
                </Text>
                <Text muted>
                  {languages.find(({ id }) => id === language)?.title}: {labels[state]}
                </Text>
              </Flex>
            </Card>
          ))}
        </Card>
      </Stack>
    </Container>
  )
}
