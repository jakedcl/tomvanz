import {HomeIcon} from '@sanity/icons/Home'
import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {dataset, projectId} from './src/lib/sanity/env'
import {schemaTypes} from './src/sanity/schemaTypes'
import {structure} from './src/sanity/structure'
import {StudioHub} from './src/sanity/components/StudioHub'

export default defineConfig({
  name: 'tomvanz',
  title: 'Tom Vanz',
  projectId,
  dataset,
  basePath: '/studio',
  // /api/parse-flight and /api/reverse-geocode need Authorization: Bearer; Studio's default
  // cookie/dual sessions do not put that token on client.config().
  auth: {loginMethod: 'token'},
  announcements: {enabled: false},
  releases: {enabled: false},
  scheduledDrafts: {enabled: false},
  tasks: {enabled: false},
  plugins: [structureTool({structure, title: 'Content'})],
  tools: (prev) => [{name: 'hub', title: 'Hub', icon: HomeIcon, component: StudioHub}, ...prev],
  schema: {types: schemaTypes},
})
