import type {StructureResolver} from 'sanity/structure'
import {apiVersion} from '../lib/sanity/env'
import {missingLocationFilter, reviewMatchesFilter} from './lib/mapContent'

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Tom Vanz')
    .items([
      S.listItem()
        .title('Site settings')
        .id('siteSettings')
        .child(S.document().schemaType('siteSettings').documentId('siteSettings')),
      S.divider(),
      S.documentTypeListItem('track').title('Routes'),
      S.documentTypeListItem('flight').title('Flights'),
      S.documentTypeListItem('photo').title('Photos'),
      S.divider(),
      S.listItem().id('missing-location').title('Photos missing GPS').child(
        S.documentList().title('Photos missing GPS').schemaType('photo')
          .apiVersion(apiVersion).filter(missingLocationFilter),
      ),
      S.listItem().id('review-matches').title('Review photo matches').child(
        S.documentList().title('Review photo matches').schemaType('photo')
          .apiVersion(apiVersion).filter(reviewMatchesFilter),
      ),
    ])
