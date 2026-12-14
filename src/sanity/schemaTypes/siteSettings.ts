import {defineArrayMember, defineField, defineType} from 'sanity'

/** Singleton: map site name and the drone → pilot registry (see {@link DEFAULT_DRONE_REGISTRY}). */
export const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Site settings',
  type: 'document',
  fields: [
    defineField({
      name: 'name',
      title: 'Site name',
      type: 'string',
      description: 'Shown in the header and page title.',
    }),
    defineField({
      name: 'drones',
      title: 'Drones',
      description:
        'Each row maps a pilot to a drone model and optional aircraft serial from DJI flight logs. Empty list uses built-in defaults in the site code.',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'object',
          name: 'droneEntry',
          fields: [
            defineField({name: 'pilot', title: 'Pilot', type: 'string', validation: (Rule) => Rule.required()}),
            defineField({name: 'model', title: 'Drone model', type: 'string', validation: (Rule) => Rule.required()}),
            defineField({
              name: 'serial',
              title: 'Aircraft serial',
              type: 'string',
              description: 'From the DJI log (`aircraftSerial`). When set, this row wins over model-only guesses.',
            }),
          ],
          preview: {
            select: {pilot: 'pilot', model: 'model', serial: 'serial'},
            prepare({pilot, model, serial}) {
              return {
                title: [pilot, model].filter(Boolean).join(' · ') || 'Drone',
                subtitle: serial || 'No serial',
              }
            },
          },
        }),
      ],
    }),
  ],
})