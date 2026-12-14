export interface SurveyOption {
  value: string;
  key: string;
  defaultLabel: string;
}

export const Q1_DISCOVERY_OPTIONS: SurveyOption[] = [
  { value: 'WeChat', key: 'survey.q1.optWechat', defaultLabel: 'WeChat' },
  { value: 'Instagram', key: 'survey.q1.optInstagram', defaultLabel: 'Instagram' },
  { value: 'TikTok', key: 'survey.q1.optTiktok', defaultLabel: 'TikTok' },
  { value: 'Friends or word of mouth', key: 'survey.q1.optFriends', defaultLabel: 'Friends or word of mouth' },
  { value: 'Event promotion or advertising', key: 'survey.q1.optPromo', defaultLabel: 'Event promotion or advertising' },
  { value: 'Other', key: 'survey.q1.optOther', defaultLabel: 'Other' },
];

export const Q2_ATTENDANCE_OPTIONS: SurveyOption[] = [
  { value: 'Just one', key: 'survey.q2.optOne', defaultLabel: 'Just one' },
  { value: '2–3 events', key: 'survey.q2.optTwoThree', defaultLabel: '2–3 events' },
  { value: '4–5 events', key: 'survey.q2.optFourFive', defaultLabel: '4–5 events' },
  { value: 'More than 5', key: 'survey.q2.optMoreFive', defaultLabel: 'More than 5' },
  {
    value: 'I follow Sound It but haven’t attended yet',
    key: 'survey.q2.optFollowNotYet',
    defaultLabel: 'I follow Sound It but haven’t attended yet',
  },
];

export const Q3_CITY_OPTIONS: SurveyOption[] = [
  { value: 'Shanghai', key: 'survey.q3.optShanghai', defaultLabel: 'Shanghai' },
  { value: 'Other', key: 'survey.q3.optOther', defaultLabel: 'Other (please specify)' },
];

export const Q4_EVENTS_OPTIONS: SurveyOption[] = [
  { value: 'R&B & Slow Sessions', key: 'survey.events.rnb', defaultLabel: 'R&B & Slow Sessions' },
  { value: 'Beatz of Afrika', key: 'survey.events.boa', defaultLabel: 'Beatz of Afrika' },
  { value: 'Sound It Party', key: 'survey.events.party', defaultLabel: 'Sound It Party' },
  { value: 'None yet', key: 'survey.q4.optNoneYet', defaultLabel: 'None yet' },
];

export const Q6_ASPECTS: SurveyOption[] = [
  { value: 'music_selection', key: 'survey.q6.musicSelection', defaultLabel: 'Music selection' },
  { value: 'djs_performers', key: 'survey.q6.djsPerformers', defaultLabel: 'DJs and performers' },
  { value: 'sound_quality', key: 'survey.q6.soundQuality', defaultLabel: 'Sound quality' },
  { value: 'lighting_production', key: 'survey.q6.lightingProduction', defaultLabel: 'Lighting and production' },
  { value: 'venue_location', key: 'survey.q6.venueLocation', defaultLabel: 'Venue and location' },
  { value: 'event_organization', key: 'survey.q6.eventOrganization', defaultLabel: 'Event organization' },
  { value: 'atmosphere_crowd', key: 'survey.q6.atmosphereCrowd', defaultLabel: 'Atmosphere and crowd' },
  { value: 'ticket_pricing_value', key: 'survey.q6.ticketPricingValue', defaultLabel: 'Ticket pricing and value for money' },
  { value: 'overall_experience', key: 'survey.q6.overallExperience', defaultLabel: 'Overall experience' },
];

export const Q7_FAVOURITE_OPTIONS: SurveyOption[] = [
  { value: 'R&B & Slow Sessions', key: 'survey.events.rnb', defaultLabel: 'R&B & Slow Sessions' },
  { value: 'Beatz of Afrika', key: 'survey.events.boa', defaultLabel: 'Beatz of Afrika' },
  { value: 'Sound It Party', key: 'survey.events.party', defaultLabel: 'Sound It Party' },
  { value: 'Other / Haven’t attended', key: 'survey.q7.optOther', defaultLabel: 'Other / Haven’t attended' },
];

export const Q8_ENJOY_OPTIONS: SurveyOption[] = [
  { value: 'Music and DJs', key: 'survey.q8.optMusicDjs', defaultLabel: 'Music and DJs' },
  { value: 'The atmosphere and energy', key: 'survey.q8.optAtmosphere', defaultLabel: 'The atmosphere and energy' },
  { value: 'Meeting people and networking', key: 'survey.q8.optNetworking', defaultLabel: 'Meeting people and networking' },
  { value: 'African culture and community', key: 'survey.q8.optCulture', defaultLabel: 'African culture and community' },
  { value: 'Venue and production', key: 'survey.q8.optVenue', defaultLabel: 'Venue and production' },
  { value: 'Performances and special guests', key: 'survey.q8.optPerformances', defaultLabel: 'Performances and special guests' },
  { value: 'The overall experience', key: 'survey.q8.optOverall', defaultLabel: 'The overall experience' },
  { value: 'Other', key: 'survey.q8.optOther', defaultLabel: 'Other' },
];

export const Q11_DISAPPOINTING_OPTIONS: SurveyOption[] = [
  { value: 'yes', key: 'survey.common.yes', defaultLabel: 'Yes' },
  { value: 'no', key: 'survey.common.no', defaultLabel: 'No' },
];

export const Q13_2027_OPTIONS: SurveyOption[] = [
  { value: 'More R&B & Slow Sessions', key: 'survey.q13.optMoreRnb', defaultLabel: 'More R&B & Slow Sessions' },
  { value: 'More Beatz of Afrika events', key: 'survey.q13.optMoreBoa', defaultLabel: 'More Beatz of Afrika events' },
  { value: 'More Sound It Party experiences', key: 'survey.q13.optMoreParty', defaultLabel: 'More Sound It Party experiences' },
  { value: 'International artists and DJs', key: 'survey.q13.optIntlArtists', defaultLabel: 'International artists and DJs' },
  { value: 'Live performances and concerts', key: 'survey.q13.optLiveConcerts', defaultLabel: 'Live performances and concerts' },
  { value: 'Bigger festivals', key: 'survey.q13.optFestivals', defaultLabel: 'Bigger festivals' },
  { value: 'Special themed events', key: 'survey.q13.optThemed', defaultLabel: 'Special themed events' },
  { value: 'Exclusive VIP experiences', key: 'survey.q13.optVip', defaultLabel: 'Exclusive VIP experiences' },
  { value: 'More collaborations and cultural experiences', key: 'survey.q13.optCollabs', defaultLabel: 'More collaborations and cultural experiences' },
];

export const Q16_COMMUNITY_OPTIONS: SurveyOption[] = [
  { value: 'yes', key: 'survey.common.yes', defaultLabel: 'Yes' },
  { value: 'maybe', key: 'survey.common.maybe', defaultLabel: 'Maybe' },
  { value: 'no', key: 'survey.common.no', defaultLabel: 'No' },
];

export const SURVEY_LOCAL_COMPLETED_KEY = 'soundit_2026_survey_completed';
export const SURVEY_LOCAL_DISMISSED_KEY = 'soundit_2026_survey_dismissed_at';
