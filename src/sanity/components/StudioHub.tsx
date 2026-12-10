'use client'

import {useEffect, useState} from 'react'
import {ActivityIcon} from '@sanity/icons/Activity'
import {EarthGlobeIcon} from '@sanity/icons/EarthGlobe'
import {ImagesIcon} from '@sanity/icons/Images'
import {LaunchIcon} from '@sanity/icons/Launch'
import {PinIcon} from '@sanity/icons/Pin'
import {PlayIcon} from '@sanity/icons/Play'
import {Box, Button, Card, Container, Flex, Grid, Heading, Spinner, Stack, Text} from '@sanity/ui'
import {useClient, useWorkspace} from 'sanity'
import {IntentLink, Link} from 'sanity/router'
import {formatMapDate} from '../../lib/format-map-date'
import {apiVersion} from '../../lib/sanity/env'
import type {MapHubPublishedQueryResult, MapHubQueryResult} from '../../lib/sanity/sanity.types'
import {MAP_CONTENT_LABELS, mapItemHref, type MapContentType} from '../lib/mapContent'
import {mapHubPublishedQuery, mapHubQuery} from '../lib/mapHubQueries'
import {BulkUploadTool} from './BulkUploadTool'

const contentLinks = [
  {id: 'photo', label: 'Photos', icon: ImagesIcon},
  {id: 'track', label: 'Routes', icon: ActivityIcon},
  {id: 'flight', label: 'Flights', icon: PlayIcon},
] as const

const contentIcons = {photo: ImagesIcon, track: ActivityIcon, flight: PlayIcon}

type RecentItem = {
  id: string
  type: MapContentType
  title: string
  addedAt: string
  image: string | null
  status: 'Draft' | 'Draft changes' | 'On the map' | 'Off the map'
  onMap: boolean
}

type HubData = {
  recent: RecentItem[]
  missingLocation: number
  reviewMatches: number
}

function RecentItems({items}: {items: RecentItem[]}) {
  if (!items.length) {
    return <Text size={1} muted>New photos, routes, and flights will appear here after you add them.</Text>
  }
  return (
    <Card border radius={3} overflow="hidden">
      {items.map((item, index) => {
        const Icon = contentIcons[item.type]
        return (
          <Card key={item.id} borderTop={index > 0} padding={3}>
            <Flex align="center" justify="space-between" gap={3} wrap="wrap">
              <Flex align="center" gap={3} style={{minWidth: 0, flex: '1 1 13rem'}}>
                <Card tone="transparent" radius={2} overflow="hidden" style={{width: 44, height: 44, flexShrink: 0}}>
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`${item.image}?w=88&h=88&fit=crop&auto=format`}
                      width={44}
                      height={44}
                      loading="lazy"
                      alt=""
                      style={{display: 'block', objectFit: 'cover'}}
                    />
                  ) : (
                    <Flex align="center" justify="center" height="fill" aria-hidden>
                      <Text size={3}><Icon /></Text>
                    </Flex>
                  )}
                </Card>
                <Stack gap={2} style={{minWidth: 0}}>
                  <Text size={1} weight="semibold" textOverflow="ellipsis" title={item.title}>{item.title}</Text>
                  <Text size={1} muted>
                    {[MAP_CONTENT_LABELS[item.type], formatMapDate(item.addedAt), item.status].join(' · ')}
                  </Text>
                </Stack>
              </Flex>
              <Flex gap={2} wrap="wrap">
                <Button
                  as={IntentLink}
                  intent="edit"
                  params={{id: item.id, type: item.type}}
                  mode="ghost"
                  fontSize={1}
                  text="Edit"
                  aria-label={`Edit ${item.title}`}
                />
                {item.onMap ? (
                  <Button
                    as="a"
                    href={mapItemHref(item.type, item.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    mode="bleed"
                    fontSize={1}
                    text="View on map"
                    iconRight={LaunchIcon}
                    aria-label={`View ${item.title} on map`}
                  />
                ) : null}
              </Flex>
            </Flex>
          </Card>
        )
      })}
    </Card>
  )
}

export function StudioHub() {
  const client = useClient({apiVersion})
  const {basePath} = useWorkspace()
  const contentPath = `${basePath.replace(/\/$/, '')}/structure`
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<HubData | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const options = {signal: controller.signal}
    async function load() {
      try {
        const freshClient = client.withConfig({useCdn: false})
        const hub = await freshClient.fetch<MapHubQueryResult>(mapHubQuery, {}, {...options, perspective: 'drafts'})
        const ids = hub.recent.map((item) => item._id)
        const published = ids.length
          ? await freshClient.fetch<MapHubPublishedQueryResult>(mapHubPublishedQuery, {ids}, {...options, perspective: 'published'})
          : []
        const publishedById = new Map(published.map((item) => [item._id, item]))
        const recent = hub.recent.map((item): RecentItem => {
          const live = publishedById.get(item._id)
          return {
            id: item._id,
            type: item._type,
            title: item.title?.trim() || `Untitled ${MAP_CONTENT_LABELS[item._type].toLowerCase()}`,
            addedAt: item._createdAt,
            image: item.image,
            onMap: live?.onMap === true,
            status: !live ? 'Draft' : item.isDraft ? 'Draft changes' : live.onMap ? 'On the map' : 'Off the map',
          }
        })
        if (!controller.signal.aborted) {
          setData({...hub, recent})
          setFailed(false)
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [client, revision])

  const refresh = () => {
    setFailed(false)
    setRevision((value) => value + 1)
  }

  return (
    <Box padding={[3, 4, 5, 6]} style={{overflow: 'auto', height: '100%'}}>
      <Container width={2}>
        <Stack gap={5}>
          <Flex align="center" justify="space-between" gap={3} wrap="wrap">
            <Heading as="h1" size={4}>Tom’s map</Heading>
            <Flex gap={2} wrap="wrap">
              <Button as="a" href="/droneclips" target="_blank" rel="noopener noreferrer"
                text="Compress videos" iconRight={LaunchIcon} mode="bleed" />
              <Button as="a" href="/map" target="_blank" rel="noopener noreferrer"
                text="View map" icon={EarthGlobeIcon} mode="ghost" />
            </Flex>
          </Flex>

          <BulkUploadTool onUploadsFinished={refresh} />

          {data && (data.missingLocation > 0 || data.reviewMatches > 0) ? (
            <Card tone="caution" border radius={3} padding={3}>
              <Stack gap={3}>
                <Heading as="h2" size={1}>Needs attention</Heading>
                <Flex gap={2} wrap="wrap">
                  {data.missingLocation > 0 ? (
                    <Button as={Link} href={`${contentPath}/missing-location`} mode="ghost" icon={PinIcon}
                      text={`Place ${data.missingLocation} photo${data.missingLocation === 1 ? '' : 's'} missing GPS`} />
                  ) : null}
                  {data.reviewMatches > 0 ? (
                    <Button as={Link} href={`${contentPath}/review-matches`} mode="ghost"
                      text={`Review ${data.reviewMatches} photo match${data.reviewMatches === 1 ? '' : 'es'}`} />
                  ) : null}
                </Flex>
              </Stack>
            </Card>
          ) : null}

          <Stack gap={3}>
            <Heading as="h2" size={1}>Edit what’s on the map</Heading>
            <Grid gridTemplateColumns={[1, 1, 3]} gap={2}>
              {contentLinks.map(({id, label, icon}) => (
                <Button key={id} as={Link} href={`${contentPath}/${id}`} mode="ghost" icon={icon} text={label} />
              ))}
            </Grid>
            <Text size={1} muted>Publish your edits to update the map. It can take about a minute to refresh.</Text>
          </Stack>

          <Stack gap={3}>
            <Heading as="h2" size={1}>Recently added</Heading>
            {failed ? (
              <Flex align="center" gap={3} wrap="wrap" role="status">
                <Text size={1} muted>Couldn’t refresh recent items or follow-ups.</Text>
                <Button text="Retry" mode="ghost" fontSize={1} onClick={refresh} />
              </Flex>
            ) : null}
            {data ? <RecentItems items={data.recent} /> : !failed ? (
              <Flex align="center" gap={2} role="status">
                <Spinner muted />
                <Text size={1} muted>Loading recent items…</Text>
              </Flex>
            ) : null}
          </Stack>
        </Stack>
      </Container>
    </Box>
  )
}
