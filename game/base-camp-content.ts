import { seededRandom } from "../environment/terrain";
import { dailyIdentity, validateMountain, type BaseCampMountain, type Impossible } from "./daily";

const edition: readonly Impossible[] = [
  {
    id: "canada-capital", kind: "impossible", category: "Geography",
    prompt: "Which city is the national capital of Canada?",
    sources: [{ label: "Government of Canada · Land and climate", url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/settle-canada/land-climate.html" }],
    options: [
      { id: "ottawa", text: "Ottawa", classification: "correct", explanation: "Ottawa is Canada’s capital and the seat of its federal Parliament." },
      { id: "toronto", text: "Toronto", classification: "plausibleWrong", explanation: "Toronto is the capital of Ontario. Ottawa is the national capital." },
      { id: "huron", text: "Lake Huron", classification: "impossible", explanation: "Lake Huron is a Great Lake. A lake cannot be a capital city." },
    ],
  },
  {
    id: "planet-after-earth", kind: "impossible", category: "Science",
    prompt: "Ordering the eight planets from the Sun outward, which planet comes immediately after Earth?",
    sources: [
      { label: "NASA · About the Planets", url: "https://science.nasa.gov/solar-system/planets/" },
      { label: "NASA · Moon Facts", url: "https://science.nasa.gov/moon/facts/" },
    ],
    options: [
      { id: "venus", text: "Venus", classification: "plausibleWrong", explanation: "Venus is Earth’s neighbouring planet on the side closer to the Sun." },
      { id: "moon", text: "Earth’s Moon", classification: "impossible", explanation: "The Moon is Earth’s natural satellite and is outside the set of eight planets." },
      { id: "mars", text: "Mars", classification: "correct", explanation: "Earth is third from the Sun. Mars is fourth." },
    ],
  },
  {
    id: "first-moon-landing", kind: "impossible", category: "History",
    prompt: "In which year did Apollo astronauts first land on the Moon?",
    sources: [{ label: "NASA · What Was the Apollo Program?", url: "https://www.nasa.gov/learning-resources/for-kids-and-students/what-was-the-apollo-program/" }],
    options: [
      { id: "1972", text: "1972", classification: "plausibleWrong", explanation: "Apollo 17 made the last Apollo Moon landing in 1972." },
      { id: "1969", text: "1969", classification: "correct", explanation: "Apollo 11 made the first crewed Moon landing in July 1969." },
      { id: "1492", text: "1492", classification: "impossible", explanation: "1492 predates the Apollo programme by almost five centuries." },
    ],
  },
  {
    id: "london-games", kind: "impossible", category: "Sport",
    prompt: "Which city hosted the 2012 Summer Olympic Games?",
    sources: [{ label: "International Olympic Committee · 2012 Host City Election", url: "https://www.olympics.com/ioc/2012-host-city-election" }],
    options: [
      { id: "mars", text: "Mars", classification: "impossible", explanation: "Mars is a planet, so it could not be the host city." },
      { id: "paris", text: "Paris", classification: "plausibleWrong", explanation: "Paris was a finalist in the 2012 host-city election. London won the vote." },
      { id: "london", text: "London", classification: "correct", explanation: "The IOC selected London to host the 2012 Summer Games." },
    ],
  },
  {
    id: "hamlet-author", kind: "impossible", category: "Entertainment",
    prompt: "Who wrote the play in which Prince Hamlet seeks revenge for his father’s murder?",
    sources: [{ label: "Folger Shakespeare Library · Hamlet", url: "https://www.folger.edu/explore/shakespeares-works/hamlet/" }],
    options: [
      { id: "shakespeare", text: "William Shakespeare", classification: "correct", explanation: "The revenge tragedy Hamlet is a play by William Shakespeare." },
      { id: "hamlet", text: "Prince Hamlet", classification: "impossible", explanation: "Prince Hamlet is a fictional character in the play and could not have written it." },
      { id: "marlowe", text: "Christopher Marlowe", classification: "plausibleWrong", explanation: "Marlowe was a playwright of the same era. This play is Shakespeare’s." },
    ],
  },
  {
    id: "roman-x", kind: "impossible", category: "General knowledge",
    prompt: "What does the single standard Roman numeral X represent?",
    sources: [{ label: "The National Archives · Roman numerals", url: "https://www.nationalarchives.gov.uk/help-with-your-research/reading-old-documents/roman-numerals/" }],
    options: [
      { id: "5", text: "5", classification: "plausibleWrong", explanation: "V represents 5. X is the next basic symbol in the conventional sequence." },
      { id: "minus-10", text: "−10", classification: "impossible", explanation: "The single conventional symbol X has a positive value. It cannot represent −10." },
      { id: "10", text: "10", classification: "correct", explanation: "In standard Roman notation, X represents 10." },
    ],
  },
];

function orderOptions(mountainSeed: string, question: Impossible): Impossible {
  const random = seededRandom(`${mountainSeed}/impossible/v1/${question.id}`);
  const options = [...question.options];
  for (let index = options.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [options[index], options[swap]] = [options[swap], options[index]];
  }
  return { ...question, options };
}

/** Small editorial rotation for Task 005. Keep this edition available while its runs can be resumed. */
export function baseCampMountain(day: Date, publication: BaseCampMountain["publication"] = "published"): BaseCampMountain {
  const daily = dailyIdentity(day);
  const pairCount = edition.length / 2;
  const utcDay = Math.floor(day.getTime() / 86_400_000);
  const first = ((utcDay % pairCount) + pairCount) % pairCount * 2;
  const mountain: BaseCampMountain = {
    ...daily, schema: 1, publication, version: "base-camp-content-1",
    stages: { impossible: [orderOptions(daily.seed, edition[first]), orderOptions(daily.seed, edition[first + 1])] },
  };
  const errors = validateMountain(mountain);
  if (errors.length) throw new Error(errors.join(". "));
  return mountain;
}
