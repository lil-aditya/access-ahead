// An example statement to start from: a small, fictional bookshop, partly measured, so the
// completeness meter and the missing questions have something to show.
export const EXAMPLE = {
  kit: "access-statement/1",
  venue: {name: "Lantern Books", kind: "shop", address: "8 Mill Street, Wrenmouth", phone: "01632 960 744"},
  verified: {date: "2026-12-01", by: "Our staff, with a tape measure"},
  opening: [{days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], from: "09:30", to: "17:30"}],
  entrance: {stepFree: true, route: "Front door on Mill Street", maxStepCm: 1, doorWidthCm: 82, automaticDoor: false},
  floors: [
    {name: "Shop floor", stepFree: true, what: "All books, the till and the reading corner"},
    {name: "Basement", stepFree: false, steps: 14, what: "Second-hand books; staff will fetch anything for you"},
  ],
  toilets: {accessible: false},
  hearing: {hearingLoop: true, loopWhere: "At the till"},
  sensory: {noise: "Quiet most of the day; busy on Saturday afternoons", quietTimes: [{on: {days: ["Tue"]}, from: "09:30", to: "11:00", what: "Quiet morning: music off"}]},
  assistance: {assistanceDogs: true, staff: "We fetch books from any shelf and read titles aloud"},
  sessions: [{id: "story_time_1", title: "Story time", time: "11:00", end: "11:45", on: {days: ["Sat"]}, features: ["relaxed"]}],
};
