/**
 * Featured "Singer Universe" profiles. Notes are short SK editorial summaries written for
 * the demo, not licensed biographies. Phase 3 replaces them with provider-licensed bios.
 */
export const FEATURED_ARTISTS = [
  { id: 'arijit-singh', kind: 'singer', origin: 'India', note: 'The defining voice of 2010s Hindi film romance, equally at home in aching ballads and soaring anthems.', similar: ['atif-aslam', 'kk', 'mohit-chauhan', 'sonu-nigam'] },
  { id: 'kishore-kumar', kind: 'singer', origin: 'India', note: 'Playful, tender and endlessly versatile — the voice behind countless R. D. Burman classics.', similar: ['mohammed-rafi', 'rd-burman', 'mukesh', 'manna-dey'] },
  { id: 'lata-mangeshkar', kind: 'singer', origin: 'India', note: 'Across seven decades her voice became the sound of Indian film music itself.', similar: ['asha-bhosle', 'shreya-ghoshal', 'alka-yagnik', 'mohammed-rafi'] },
  { id: 'sonu-nigam', kind: 'singer', origin: 'India', note: 'Clear, expressive and fearless — from 90s anthems to quiet ballads of longing.', similar: ['kk', 'shaan', 'udit-narayan', 'arijit-singh'] },
  { id: 'shreya-ghoshal', kind: 'singer', origin: 'India', note: 'Classical precision with cinematic warmth; a voice built for both raag and romance.', similar: ['lata-mangeshkar', 'alka-yagnik', 'kavita-krishnamurthy', 'sonu-nigam'] },
  { id: 'asha-bhosle', kind: 'singer', origin: 'India', note: 'From cabaret to ghazal, the most adventurous voice of Hindi film song.', similar: ['lata-mangeshkar', 'rd-burman', 'kishore-kumar', 'mohammed-rafi'] },
  { id: 'mohammed-rafi', kind: 'singer', origin: 'India', note: 'Velvet romance and soaring devotion — the golden era sang through him.', similar: ['kishore-kumar', 'mukesh', 'manna-dey', 'lata-mangeshkar'] },
  { id: 'udit-narayan', kind: 'singer', origin: 'India', note: 'The voice of 90s screen romance, bright and instantly recognisable.', similar: ['kumar-sanu', 'alka-yagnik', 'sonu-nigam', 'abhijeet'] },
  { id: 'atif-aslam', kind: 'singer', origin: 'Pakistan', note: 'Raw, soulful vocals that made the late-2000s ballad unforgettable.', similar: ['arijit-singh', 'kk', 'rahat-fateh-ali-khan', 'mohit-chauhan'] },
  { id: 'kk', kind: 'singer', origin: 'India', note: 'Pure-hearted delivery that turned film songs and friendship anthems into lifelong companions.', similar: ['sonu-nigam', 'atif-aslam', 'arijit-singh', 'shaan'] },
  { id: 'alka-yagnik', kind: 'singer', origin: 'India', note: 'Sweetness and sincerity across three decades of Hindi film duets.', similar: ['udit-narayan', 'kumar-sanu', 'kavita-krishnamurthy', 'shreya-ghoshal'] },
  { id: 'kumar-sanu', kind: 'singer', origin: 'India', note: 'Synonymous with the melodic romance of early 90s soundtracks.', similar: ['udit-narayan', 'alka-yagnik', 'anuradha-paudwal', 'sonu-nigam'] },
  { id: 'mohit-chauhan', kind: 'singer', origin: 'India', note: 'Folk-rooted warmth and a wanderer’s spirit — the voice of the open road.', similar: ['arijit-singh', 'kk', 'atif-aslam', 'ar-rahman'] },
  { id: 'ar-rahman', kind: 'composer', origin: 'India', note: 'Composer who reimagined film music with global textures, sufi depth and studio innovation.', similar: ['pritam', 'shankar-ehsaan-loy', 'ilaiyaraaja', 'ajay-atul'] },
  { id: 'rd-burman', kind: 'composer', origin: 'India', note: 'Pancham — the restless innovator behind the sound of 70s Hindi cinema.', similar: ['sd-burman', 'kishore-kumar', 'asha-bhosle', 'laxmikant-pyarelal'] },
  { id: 'pritam', kind: 'composer', origin: 'India', note: 'Hit-maker of modern Hindi film soundtracks, from club anthems to heartbreak ballads.', similar: ['ar-rahman', 'vishal-shekhar', 'shankar-ehsaan-loy', 'arijit-singh'] },
  { id: 'jagjit-singh', kind: 'singer', origin: 'India', note: 'Brought the ghazal to everyday listeners with unhurried, intimate delivery.', similar: ['ghulam-ali', 'nusrat-fateh-ali-khan', 'hariharan', 'kailash-kher'] },
  { id: 'nusrat-fateh-ali-khan', kind: 'singer', origin: 'Pakistan', note: 'The towering voice of qawwali, carrying sufi devotion to the whole world.', similar: ['rahat-fateh-ali-khan', 'kailash-kher', 'jagjit-singh', 'ar-rahman'] },
  { id: 'diljit-dosanjh', kind: 'singer', origin: 'India', note: 'Punjabi pop star with global reach, effortless swagger and folk roots.', similar: ['daler-mehndi', 'mannat-noor', 'mika-singh', 'sukhwinder-singh'] },
  { id: 'ajay-atul', kind: 'composer', origin: 'India', note: 'Marathi brothers whose orchestral folk energy fills stadiums and wedding floors alike.', similar: ['ar-rahman', 'shankar-ehsaan-loy', 'amit-trivedi', 'pritam'] },
  { id: 'prateek-kuhad', kind: 'singer', origin: 'India', note: 'Hushed, honest indie songwriting in Hindi and English.', similar: ['the-local-train', 'ritviz', 'ed-sheeran', 'mohit-chauhan'] },
  { id: 'taylor-swift', kind: 'singer', origin: 'United States', note: 'Songwriter whose diary-like storytelling moved from country to stadium pop.', similar: ['ed-sheeran', 'adele', 'dua-lipa', 'coldplay'] },
  { id: 'ed-sheeran', kind: 'singer', origin: 'United Kingdom', note: 'Loop-pedal busker turned global hit-maker of wedding songs and pop.', similar: ['taylor-swift', 'coldplay', 'adele', 'prateek-kuhad'] },
  { id: 'the-weeknd', kind: 'singer', origin: 'Canada', note: 'Neon-lit synth-pop and late-night R&B with a cinematic edge.', similar: ['dua-lipa', 'daft-punk', 'taylor-swift', 'ed-sheeran'] },
  { id: 'coldplay', kind: 'band', origin: 'United Kingdom', note: 'Anthemic, hopeful rock that sounds best sung back by a crowd.', similar: ['ed-sheeran', 'adele', 'queen', 'the-weeknd'] },
  { id: 'adele', kind: 'singer', origin: 'United Kingdom', note: 'Powerhouse vocals and devastating ballads about love and loss.', similar: ['ed-sheeran', 'taylor-swift', 'sia', 'coldplay'] },
];
