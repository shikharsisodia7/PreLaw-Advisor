/**
 * Photographs used on public pages. Every image is published on Unsplash under the Unsplash
 * License (free for commercial and non-commercial use, no permission needed; see
 * https://unsplash.com/license). Each was checked on 2026-12-12 as a free photo, not an
 * Unsplash+ image. Attribution is not required, but we credit each photographer on /about.
 * None depicts Santa Clara University or any law school, and none implies an endorsement.
 */
export type PhotoCredit = {
  file: string;
  subject: string;
  photographer: string;
  source: string;
};

export const PHOTO_LICENSE = {
  name: "Unsplash License",
  url: "https://unsplash.com/license",
  checked: "2026-12-12",
} as const;

export const PHOTO_CREDITS: PhotoCredit[] = [
  {
    file: "hero-campus-walk.jpg",
    subject: "Five students walking together on a campus street",
    photographer: "@eliottreyna",
    source: "https://unsplash.com/photos/jCEpN62oWL4",
  },
  {
    file: "library-reading-room.jpg",
    subject: "People studying at long tables in a library reading room",
    photographer: "@the_bhullar",
    source: "https://unsplash.com/photos/jfnSwATbriU",
  },
  {
    file: "justice-statue.jpg",
    subject: "A statue of Justice holding scales and a sword",
    photographer: "@tingeyinjurylawfirm",
    source: "https://unsplash.com/photos/DZpc4UY8ZtY",
  },
  {
    file: "lecture-hall-conversation.jpg",
    subject: "Students talking in a lecture hall",
    photographer: "@silverkblack",
    source: "https://unsplash.com/photos/TB5HpfJf7mA",
  },
  {
    file: "students-laptop.jpg",
    subject: "Students gathered around a laptop",
    photographer: "@silverkblack",
    source: "https://unsplash.com/photos/8gAbl776pc0",
  },
  {
    file: "professor-lecture.jpg",
    subject: "A teacher speaking with students in a lecture hall",
    photographer: "@silverkblack",
    source: "https://unsplash.com/photos/uk8i6pZ_qUM",
  },
  {
    file: "graduate-with-book.jpg",
    subject: "A graduate in cap and gown holding a book",
    photographer: "@modelyano",
    source: "https://unsplash.com/photos/cE6DB6u_OW4",
  },
  {
    file: "reading-in-library.jpg",
    subject: "A woman reading a book in a library",
    photographer: "@flyhan91",
    source: "https://unsplash.com/photos/SDK5pLlxF4M",
  },
  {
    file: "study-group-cafe.jpg",
    subject: "Four students working together at a table",
    photographer: "@brookecagle",
    source: "https://unsplash.com/photos/-uHVRvDr7pg",
  },
  {
    file: "students-outdoors.jpg",
    subject: "Five students sitting together outdoors",
    photographer: "@naassomz1",
    source: "https://unsplash.com/photos/Q_Sei-TqSlc",
  },
  {
    file: "campus-path.jpg",
    subject: "Students walking along a tree-lined path",
    photographer: "@meredithspencer22",
    source: "https://unsplash.com/photos/YzXF_ZxH8MM",
  },
];
