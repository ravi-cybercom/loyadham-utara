// The Gujarati for every text on the site. In a key, {n} is a number or an amount, {a} any
// text and (s) an s that may be missing; {1}, {2} … put them back in the Gujarati.
export const GU: Record<string, string> = {
  // ── Menu and frame
  'Front desk': 'ફ્રન્ટ ડેસ્ક', Records: 'રેકોર્ડ', 'Set up': 'સેટઅપ', Today: 'આજે', Occupancy: 'રૂમની સ્થિતિ', Bookings: 'બુકિંગ', Services: 'સેવાઓ', Guests: 'મહેમાનો',
  Reports: 'રિપોર્ટ', 'Room details': 'રૂમની વિગત', Rooms: 'રૂમ', Staff: 'સ્ટાફ', Users: 'યુઝર', Settings: 'સેટિંગ્સ', Events: 'ઇવેન્ટ', More: 'વધુ', Home: 'મુખ્ય',
  'Main pages': 'મુખ્ય પેજ', 'All pages': 'બધાં પેજ', Pages: 'પેજ', 'Skip to the page': 'સીધા પેજ પર જાઓ', 'Load again': 'ફરી લોડ કરો', 'Sign out': 'સાઇન આઉટ', 'Switch test user': 'ટેસ્ટ યુઝર બદલો',
  'Change password': 'પાસવર્ડ બદલો', 'Loyadham Utara': 'લોયાધામ ઉતારા', '{a} · Loyadham Utara': '{1} · લોયાધામ ઉતારા', 'Utara: rooms and guests, all in one place': 'ઉતારા: રૂમ અને મહેમાનો, બધું એક જ જગ્યાએ',
  'Test data, kept in this browser only': 'ટેસ્ટ ડેટા, ફક્ત આ બ્રાઉઝરમાં રહે છે', 'Fresh data': 'નવો ડેટા', 'Start again with fresh data?': 'નવા ડેટાથી ફરી શરૂ કરવું છે?',
  'Everything you entered in this browser is replaced with new test data.': 'આ બ્રાઉઝરમાં તમે ઉમેરેલું બધું જશે અને નવો ટેસ્ટ ડેટા આવશે.', 'Fresh test data is ready': 'નવો ટેસ્ટ ડેટા તૈયાર છે',
  Loading: 'લોડ થાય છે', 'Printed {a}': 'પ્રિન્ટ તારીખ {1}', 'Go back': 'પાછા જાઓ', Close: 'બંધ કરો', Save: 'સેવ કરો', 'Save changes': 'ફેરફાર સેવ કરો', Add: 'ઉમેરો', 'Add {a}': '{1} ઉમેરો', Copy: 'કૉપી કરો', Delete: 'કાઢી નાખો',
  Remove: 'કાઢો', Actions: 'કામ', 'Try again': 'ફરી પ્રયત્ન કરો', 'Show more': 'વધુ બતાવો', 'No match': 'કંઈ મળ્યું નહીં', Clear: 'સાફ કરો', Reload: 'ફરી લોડ કરો',
  'Something went wrong': 'કંઈક ભૂલ થઈ', 'This page stopped working. Your saved data is safe. Reloading usually fixes it.': 'આ પેજ અટકી ગયું. તમારો સેવ કરેલો ડેટા સલામત છે. ફરી લોડ કરવાથી સામાન્ય રીતે બરાબર થઈ જાય છે.',
  'Go to the first page': 'પહેલા પેજ પર જાઓ', 'This page couldn’t load': 'આ પેજ લોડ ન થયું', '{a} You’re seeing what was loaded last.': '{1} તમે છેલ્લે લોડ થયેલી માહિતી જુઓ છો.',
  'Page {n} of {n}, {n} in all': 'પેજ {1} / {2}, કુલ {3}', Previous: 'પાછળ', Next: 'આગળ', 'More results': 'વધુ પરિણામ', Yes: 'હા', No: 'ના', Excel: 'Excel', Import: 'ઇમ્પોર્ટ',
  'You’re not in an event yet': 'તમે હજી કોઈ ઇવેન્ટમાં નથી', 'Ask the Owner to add you to one, then load this page again.': 'ઓનરને કહો કે તમને ઇવેન્ટમાં ઉમેરે, પછી આ પેજ ફરી લોડ કરો.',

  // ── Signing in
  'Sign in': 'સાઇન ઇન', Email: 'ઈમેલ', Password: 'પાસવર્ડ', 'Show password': 'પાસવર્ડ બતાવો', 'Hide password': 'પાસવર્ડ છુપાવો',
  'No account, or forgot your password? Ask the Owner to set one for you.': 'એકાઉન્ટ નથી અથવા પાસવર્ડ ભૂલી ગયા છો? ઓનરને કહો, તે બનાવી આપશે.',
  'Choose a test user': 'ટેસ્ટ યુઝર પસંદ કરો', 'Everything here is made-up data. What you change stays in this browser only.': 'અહીં બધો ડેટા બનાવટી છે. તમે જે બદલો તે ફક્ત આ બ્રાઉઝરમાં રહે છે.',
  'The admin: every event': 'એડમિન: બધી ઇવેન્ટ', '{n} events, with a role in each': '{1} ઇવેન્ટ, દરેકમાં અલગ રોલ', 'Not in an event yet': 'હજી કોઈ ઇવેન્ટમાં નથી', '{a} in {a}: {a}': '{2}માં {1}: {3}', 'every page': 'બધાં પેજ', 'settings only': 'ફક્ત સેટિંગ્સ',
  'You signed in with a password someone gave you. Please set one only you know.': 'તમે બીજાએ આપેલા પાસવર્ડથી સાઇન ઇન કર્યું છે. હવે ફક્ત તમને જ ખબર હોય એવો પાસવર્ડ રાખો.', 'Choose your own password': 'તમારો પોતાનો પાસવર્ડ રાખો',
  'Present password': 'હાલનો પાસવર્ડ', 'New password': 'નવો પાસવર્ડ', 'New password again': 'નવો પાસવર્ડ ફરીથી', 'At least 8 characters': 'ઓછામાં ઓછા 8 અક્ષર', 'Save password': 'પાસવર્ડ સેવ કરો',
  'The two new passwords are not the same': 'બંને નવા પાસવર્ડ સરખા નથી', 'Your password is changed': 'તમારો પાસવર્ડ બદલાઈ ગયો',

  // ── Common words
  Room: 'રૂમ', room: 'રૂમ', rooms: 'રૂમ', Building: 'બિલ્ડિંગ', Type: 'પ્રકાર', Floor: 'માળ', Beds: 'બેડ', beds: 'બેડ', Guest: 'મહેમાન', guest: 'મહેમાન', guests: 'મહેમાન', City: 'શહેર', Phone: 'ફોન', Name: 'નામ', Gender: 'સ્ત્રી/પુરુષ', 'Age group': 'ઉંમર',
  Status: 'સ્થિતિ', Kind: 'પ્રકાર', Notes: 'નોંધ', 'Notes (optional)': 'નોંધ (જરૂરી નથી)', Total: 'કુલ', Date: 'તારીખ', From: 'ક્યારથી', To: 'ક્યાં સુધી', Male: 'પુરુષ', Female: 'સ્ત્રી', Other: 'અન્ય', male: 'પુરુષ', female: 'સ્ત્રી', other: 'અન્ય', total: 'કુલ', Adult: 'પુખ્ત', Child: 'બાળક', adult: 'પુખ્ત', child: 'બાળક',
  'Child ({a})': 'બાળક ({1})', 'child ({a})': 'બાળક ({1})', 'Checked In': 'ચેક ઇન થયેલ', 'Checked in': 'ચેક ઇન', 'Checked Out': 'ચેક આઉટ થયેલ', 'Checked out': 'ચેક આઉટ', Reserved: 'રિઝર્વ', reserved: 'રિઝર્વ', Cancelled: 'રદ', cancelled: 'રદ', 'checked in': 'ચેક ઇન થયેલ', 'checked out': 'ચેક આઉટ થયેલ',
  Overdue: 'સમય વીત્યો', Late: 'મોડું', late: 'મોડું', today: 'આજે', tomorrow: 'કાલે', yesterday: 'ગઈકાલે', Closed: 'બંધ', Full: 'ભરેલો', Vacant: 'ખાલી', Partial: 'થોડો ભરેલો', Overbooked: 'વધુ બુકિંગ', Open: 'ખુલ્લું', Now: 'હમણાં', Free: 'મફત', Price: 'ભાવ', Paid: 'મળ્યા',
  '{n} free': '{1} ખાલી', 'Over by {n}': '{1} વધારે', 'Walk-In': 'સીધા આવેલ', 'Walk-in': 'સીધા આવેલ', 'walk-in': 'સીધા આવેલ', 'Walk-ins': 'સીધા આવેલ', Reservation: 'રિઝર્વેશન', reservation: 'રિઝર્વેશન', Reservations: 'રિઝર્વેશન', Booking: 'બુકિંગ',
  'Room {a}': 'રૂમ {1}', '{a}: {a}': '{1}: {2}', ': {a}': ': {1}', 'Still to pay: {a}': 'ચૂકવવાના બાકી: {1}', '{n} open': '{1} બાકી', '{n} man': '{1} પુરુષ', '{n} men': '{1} પુરુષ', '{n} woman': '{1} સ્ત્રી', '{n} women': '{1} સ્ત્રી', '{n} child': '{1} બાળક', '{n} children': '{1} બાળકો', '{n} other': '{1} અન્ય', '{a} and {n} other(s)': '{1} અને બીજા {2}', '{n} of {n}': '{2}માંથી {1}', 'of {n}': 'કુલ {1}', 'of {n} beds': '/ {1} બેડ', '{n}% of the beds': 'કુલ બેડના {1}%',
  '{n} guest(s)': '{1} મહેમાન', '{n} room(s)': '{1} રૂમ', '{n} bed(s)': '{1} બેડ', '{n} booking(s)': '{1} બુકિંગ', 
  Mattress: 'ગાદલું', Pillow: 'ઓશીકું', Blanket: 'ધાબળો', mattress: 'ગાદલું', pillow: 'ઓશીકું', blanket: 'ધાબળો', 'One {a} more': 'એક {1} વધારો', 'One {a} less': 'એક {1} ઘટાડો',
  'With {a}': 'સાથે {1}', Arrival: 'આગમન', Departure: 'વિદાય', Stay: 'રોકાણ', 'Not given': 'આપેલ નથી', 'Other rooms': 'બીજા રૂમ',

  // ── Fields
  Choices: 'વિકલ્પો', 'filter {a}': '{1} ફિલ્ટર', Filters: 'ફિલ્ટર', 'Filters, {n} on': 'ફિલ્ટર, {1} ચાલુ', 'Filters {n}': 'ફિલ્ટર {1}', 'Clear {n} filter(s)': '{1} ફિલ્ટર સાફ કરો', 'Write the date as day/month/year, like 24/12/2026': 'તારીખ દિવસ/મહિનો/વર્ષ પ્રમાણે લખો, જેમ કે 24/12/2026',
  'Choose {a} or later': '{1} કે પછીની તારીખ પસંદ કરો', 'Choose {a} or earlier': '{1} કે પહેલાંની તારીખ પસંદ કરો', 'Open the calendar for {a}': '{1} માટે કેલેન્ડર ખોલો', 'Calendar for {a}': '{1} માટે કેલેન્ડર',
  Mo: 'સો', Tu: 'મં', We: 'બુ', Th: 'ગુ', Fr: 'શુ', Sa: 'શ', Su: 'ર', 'Year before': 'પાછલું વર્ષ', 'Month before': 'પાછલો મહિનો', 'Next month': 'આગળનો મહિનો', 'Next year': 'આગળનું વર્ષ',
  'Choose a room': 'રૂમ પસંદ કરો', 'Room number or building': 'રૂમ નંબર અથવા બિલ્ડિંગ', 'No open room matches': 'આવો કોઈ ખુલ્લો રૂમ નથી', 'Add a room first, on the Rooms page': 'પહેલાં રૂમ પેજ પર રૂમ ઉમેરો',

  // ── Guests arriving and leaving
  'Leaves today': 'આજે જશે', 'Arrives today': 'આજે આવશે', 'Arrives {a}': 'આગમન {1}', 'Since {a}': '{1}થી', 'leaves {a}': 'વિદાય {1}', 'left {a}': 'ગયા {1}', 'due {a}': 'આવવાના {1}', 'to {a}': '{1} સુધી',
  'Check in': 'ચેક ઇન', 'Check in {a}': '{1}નું ચેક ઇન', 'Check out': 'ચેક આઉટ', 'Check out {a}': '{1}નું ચેક આઉટ', 'Check out {a}?': '{1}નું ચેક આઉટ કરવું છે?', '{a} is checked in': '{1}નું ચેક ઇન થયું', '{a} are checked in': '{1}નું ચેક ઇન થયું', '{a} is checked out': '{1}નું ચેક આઉટ થયું', '{a} are checked out': '{1}નું ચેક આઉટ થયું',
  'This frees {n} beds in room {a}.': 'રૂમ {2}માં {1} બેડ ખાલી થશે.', 'This frees their bed in room {a}.': 'રૂમ {1}માં તેમનો બેડ ખાલી થશે.',
  'All bedding is back': 'બધું પાથરણું પાછું મળ્યું', 'They were given {a}': 'તેમને આપેલું: {1}', 'Not returned': 'પાછું નથી આવ્યું', 'Bedding given': 'આપેલું પાથરણું', 'Left to give: {a}': 'આપવા માટે બાકી: {1}',
  '{n} is not paid yet. If they leave without paying, it stays on the not paid list.': '{1} હજી બાકી છે. ચૂકવ્યા વગર જાય તો તે બાકીની યાદીમાં રહેશે.',
  Cancel: 'રદ કરો', 'Cancel reservation': 'રિઝર્વેશન રદ કરો', 'Cancel {n} reservations': '{1} રિઝર્વેશન રદ કરો', 'Cancel {a}’s reservation': '{1}નું રિઝર્વેશન રદ કરો', 'Cancel {a}’s reservation?': '{1}નું રિઝર્વેશન રદ કરવું છે?', 'The reservation is cancelled': 'રિઝર્વેશન રદ થયું', 'The reservations are cancelled': 'રિઝર્વેશન રદ થયાં',
  'The bed in room {a} becomes free. The booking stays in Guests as cancelled.': 'રૂમ {1}માં બેડ ખાલી થશે. બુકિંગ મહેમાનોમાં રદ તરીકે રહેશે.', '{n} beds in room {a} become free. The bookings stay in Guests as cancelled.': 'રૂમ {2}માં {1} બેડ ખાલી થશે. બુકિંગ મહેમાનોમાં રદ તરીકે રહેશે.',
  'Give back {n}': '{1} પાછા આપો', 'It no longer counts as money received': 'આ રકમ હવે મળેલી રકમમાં નહીં ગણાય', 'Off: you keep the money, and it stays in the reports': 'બંધ: રકમ તમારી પાસે રહે છે અને રિપોર્ટમાં ગણાય છે',
  'Send {a}’s receipt on WhatsApp': '{1}ની રસીદ WhatsApp પર મોકલો', 'Send receipt': 'રસીદ મોકલો', 'Take payment': 'પેમેન્ટ લો', 'Take payment from {a}': '{1} પાસેથી પેમેન્ટ લો',
  '{n} for each guest, {n} of {n} beds taken': 'દરેક મહેમાનના {1}, {3}માંથી {2} બેડ ભરેલા', 'No charge, {n} of {n} beds taken': 'મફત, {2}માંથી {1} બેડ ભરેલા',
  '{n} for each guest, {n} of {n} beds taken, so you’ll be asked before adding more': 'દરેક મહેમાનના {1}, {3}માંથી {2} બેડ ભરેલા, એટલે વધુ ઉમેરતાં પહેલાં પૂછવામાં આવશે', 'No charge, {n} of {n} beds taken, so you’ll be asked before adding more': 'મફત, {2}માંથી {1} બેડ ભરેલા, એટલે વધુ ઉમેરતાં પહેલાં પૂછવામાં આવશે',
  'Overbook this room?': 'આ રૂમમાં વધુ બુકિંગ કરવું છે?', 'Add anyway': 'તોપણ ઉમેરો', 'The room will show as overbooked.': 'રૂમ વધુ બુકિંગવાળો દેખાશે.',

  // ── Payments
  'Paid {n}': '{1} મળ્યા', '{n} paid': '{1} મળ્યા', '{n} not paid': '{1} બાકી', 'by cash': 'રોકડથી', 'by UPI': 'UPIથી', Cash: 'રોકડ', UPI: 'UPI', 'What they really paid': 'ખરેખર કેટલા આપ્યા', '{n} discount on {n}': '{2} પર {1} છૂટ', '{n} discount': '{1} છૂટ', '{n} more than the price': 'ભાવ કરતાં {1} વધારે', 'The full price': 'પૂરો ભાવ',
  'Amount received': 'મળેલી રકમ', 'Paid by': 'શેનાથી ચૂકવ્યું', 'UPI QR code for {n}': '{1} માટે UPI QR કોડ', 'The guest scans this with any UPI app.': 'મહેમાન કોઈ પણ UPI એપથી સ્કેન કરી શકે.', 'Save after you see the money arrive.': 'રકમ આવેલી જુઓ પછી જ સેવ કરો.', 'To show a QR code here, add your UPI ID in Settings.': 'અહીં QR કોડ બતાવવા સેટિંગ્સમાં તમારું UPI ID ઉમેરો.',
  'Payment received': 'પેમેન્ટ મળ્યું', Payment: 'પેમેન્ટ', '{n} for the stay of {n} guests': '{2} મહેમાનના રોકાણના {1}', '{n} for this guest’s stay': 'આ મહેમાનના રોકાણના {1}', 'Payment from {a}': '{1} તરફથી પેમેન્ટ', 'Room {a}, {n} to pay': 'રૂમ {1}, {2} ચૂકવવાના', 'Mark as paid': 'મળ્યું તરીકે નોંધો', '{a} paid {n}': '{1} તરફથી {2} મળ્યા', '{a} by {a}': '{1}, લેનાર {2}',

  // ── Bookings
  'Kind of booking': 'બુકિંગનો પ્રકાર', 'Check in now': 'હમણાં ચેક ઇન', 'Check a guest in': 'મહેમાનનું ચેક ઇન', 'New reservation': 'નવું રિઝર્વેશન', 'New booking': 'નવું બુકિંગ', 'Guest’s name': 'મહેમાનનું નામ', 'Check-in date': 'ચેક ઇન તારીખ', 'Arrives on': 'આગમન તારીખ', 'Leaves on': 'વિદાય તારીખ',
  'Check in {n} guests': '{1} મહેમાનનું ચેક ઇન', 'Save {n} reservations': '{1} રિઝર્વેશન સેવ કરો', 'Save reservation': 'રિઝર્વેશન સેવ કરો', 'Booking {n}, room {a}, {n} paid': 'બુકિંગ {1}, રૂમ {2}, {3} મળ્યા', 'Booking {n}, room {a}': 'બુકિંગ {1}, રૂમ {2}', 'Hide this': 'આ છુપાવો',
  '{a} is checked in to {a}': '{1}નું {2}માં ચેક ઇન થયું', '{a} is booked into {a}': '{1}નું {2}માં બુકિંગ થયું', '{a} and {n} more are checked in to {a}': '{1} અને બીજા {2}નું {3}માં ચેક ઇન થયું', '{a} and {n} more are booked into {a}': '{1} અને બીજા {2}નું {3}માં બુકિંગ થયું',
  'Name, room, city or phone': 'નામ, રૂમ, શહેર કે ફોન', 'Not paid': 'બાકી', 'Not paid {n}': 'બાકી {1}', 'Guests staying': 'રોકાયેલા મહેમાનો', 'No one is checked in': 'કોઈનું ચેક ઇન નથી', 'No reservations': 'કોઈ રિઝર્વેશન નથી',
  'Add a family member': 'પરિવારના સભ્ય ઉમેરો', 'Family member {n}': 'પરિવારના સભ્ય {1}', 'Name of guest {n}': 'મહેમાન {1}નું નામ', 'Take guest {n} off': 'મહેમાન {1} કાઢો',

  // ── Requests and the public page
  Requests: 'વિનંતીઓ', New: 'નવી', '{n} new': '{1} નવી', 'Nobody gets a bed until you approve and choose a room': 'તમે મંજૂર કરીને રૂમ પસંદ કરો પછી જ બેડ મળે છે', 'No requests yet': 'હજી કોઈ વિનંતી નથી', 'They show here as soon as someone sends the form.': 'કોઈ ફોર્મ મોકલે કે તરત અહીં દેખાશે.', 'Turn the page on, then share its link.': 'પેજ ચાલુ કરો, પછી તેની લિંક મોકલો.', 'The page is off. An Owner can turn it on here.': 'પેજ બંધ છે. ઓનર અહીંથી ચાલુ કરી શકે છે.',
  'They aren’t told by themselves. You can message them on WhatsApp afterwards.': 'તેમને આપોઆપ જાણ થતી નથી. પછી તમે WhatsApp પર મેસેજ કરી શકો છો.', 'Refuse {a}’s request?': '{1}ની વિનંતી નામંજૂર કરવી છે?', 'Refuse {a}’s request': '{1}ની વિનંતી નામંજૂર કરો', Refuse: 'નામંજૂર કરો', 'The request is refused': 'વિનંતી નામંજૂર થઈ', Approve: 'મંજૂર કરો', 'Approve {a}’s request': '{1}ની વિનંતી મંજૂર કરો',
  'Let guests ask for a room online': 'મહેમાનો ઓનલાઇન રૂમ માગી શકે', 'On: anyone with this link can send a request, without signing in': 'ચાલુ: આ લિંક જેની પાસે હોય તે સાઇન ઇન વગર વિનંતી મોકલી શકે', 'Off: the page is closed. Turn it on to get a link to share.': 'બંધ: પેજ બંધ છે. ચાલુ કરો એટલે મોકલવા માટે લિંક મળશે.', 'The page is open': 'પેજ ચાલુ થયું', 'The page is closed': 'પેજ બંધ થયું',
  'Copy link': 'લિંક કૉપી કરો', 'The link is copied': 'લિંક કૉપી થઈ', 'Share on WhatsApp': 'WhatsApp પર મોકલો', 'See the page': 'પેજ જુઓ', 'Public page': 'જાહેર પેજ', Approved: 'મંજૂર', Refused: 'નામંજૂર', approved: 'મંજૂર', refused: 'નામંજૂર', 'would like {a}': '{1} જોઈએ છે', 'Sent {a}': 'મોકલ્યું {1}', 'answered by {a}': 'જવાબ આપનાર {1}', 'Tell them': 'તેમને જણાવો',
  '{a} has a bed in {a}': '{1}ને {2}માં બેડ મળ્યો', '{n} guest(s), from {a}': '{1} મહેમાન, {2}થી', 'Reserve the bed': 'બેડ રિઝર્વ કરો', 'Reserve {n} beds': '{1} બેડ રિઝર્વ કરો', '1 new room request is waiting': 'રૂમની 1 નવી વિનંતી રાહ જુએ છે', '{n} new room requests are waiting': 'રૂમની {1} નવી વિનંતીઓ રાહ જુએ છે',
  'Ask for a room': 'રૂમ માટે વિનંતી', 'Your request is sent': 'તમારી વિનંતી મોકલાઈ ગઈ', 'This isn’t a booking yet. The team will answer you on {a}.': 'આ હજી બુકિંગ નથી. ટીમ તમને {1} પર જવાબ આપશે.', 'Send another request': 'બીજી વિનંતી મોકલો', 'Your name': 'તમારું નામ', 'Any room': 'કોઈ પણ રૂમ', 'Anything we should know? (optional)': 'અમને કંઈ જણાવવું છે? (જરૂરી નથી)', 'Send request': 'વિનંતી મોકલો',
  '{a}: we’re sorry, we can’t give you a room for {a}.': '{1}: માફ કરશો, {2} માટે અમે તમને રૂમ આપી શકીએ તેમ નથી.', 'Guest: {a}': 'મહેમાન: {1}', 'Check-in': 'ચેક ઇન', 'Check-out': 'ચેક આઉટ', Leaving: 'વિદાય', 'Paid: {a}': 'મળ્યા: {1}', '{n} ({a})': '{1} ({2})',

  // ── Rooms for men and for women, and days of their own
  Anyone: 'બધા', Men: 'પુરુષો', Women: 'સ્ત્રીઓ', men: 'પુરુષો', women: 'સ્ત્રીઓ', For: 'કોના માટે', 'Who can stay here?': 'અહીં કોણ રહી શકે?', 'Only men': 'ફક્ત પુરુષો', 'Only women': 'ફક્ત સ્ત્રીઓ', 'Children can stay here with a parent': 'બાળકો માતા કે પિતા સાથે અહીં રહી શકે',
  'Men and women': 'પુરુષો અને સ્ત્રીઓ', 'All rooms': 'બધા રૂમ', 'Only for men': 'ફક્ત પુરુષો માટે', 'Only for women': 'ફક્ત સ્ત્રીઓ માટે', 'For anyone': 'બધા માટે', 'only for {a}': 'ફક્ત {1} માટે', 'of {n}. Only men: {n}, only women: {n}': 'કુલ {1}. ફક્ત પુરુષો: {2}, ફક્ત સ્ત્રીઓ: {3}',
  'Room {a} is only for {a}, so it can’t take {a}': 'રૂમ {1} ફક્ત {2} માટે છે, એટલે તેમાં {3} રહી ન શકે', 'Room {a} can’t be only for {a} yet. Move {a} first.': 'રૂમ {1} હમણાં ફક્ત {2} માટે ન કરી શકાય. પહેલાં {3}ને બીજા રૂમમાં ખસેડો.', '{a} and {n} more': '{1} અને બીજા {2}',
  'Rooms for the family': 'પરિવાર માટે રૂમ', 'Separate rooms for men and women': 'પુરુષો અને સ્ત્રીઓ માટે અલગ રૂમ', 'Off: everyone shares one room': 'બંધ: બધા એક જ રૂમમાં રહેશે', 'Room for men': 'પુરુષો માટે રૂમ', 'Room for women': 'સ્ત્રીઓ માટે રૂમ', 'stays with': 'કોની સાથે રહેશે', '{a} stays with': '{1} કોની સાથે રહેશે', 'Guest {n}': 'મહેમાન {1}',
  '{a} and family have beds in {a}': '{1} અને પરિવારને {2}માં બેડ મળ્યા', 'Overbook these rooms?': 'આ રૂમમાં વધુ બુકિંગ કરવું છે?', 'These rooms will show as overbooked.': 'આ રૂમ વધુ બુકિંગવાળા દેખાશે.',
  'This frees {n} beds in rooms {a}.': 'રૂમ {2}માં {1} બેડ ખાલી થશે.', '{n} beds in rooms {a} become free. The bookings stay in Guests as cancelled.': 'રૂમ {2}માં {1} બેડ ખાલી થશે. બુકિંગ મહેમાનોમાં રદ તરીકે રહેશે.', 'room {a}': 'રૂમ {1}', 'Booking {n}, rooms {a}, {n} paid': 'બુકિંગ {1}, રૂમ {2}, {3} મળ્યા', 'Booking {n}, rooms {a}': 'બુકિંગ {1}, રૂમ {2}',
  'Their family': 'તેમનો પરિવાર', 'Together with': 'સાથે બીજા', 'arrives {a}': 'આગમન {1}', 'Same dates for everyone': 'બધા માટે સરખી તારીખ', 'Untick it if someone comes or leaves on another day': 'કોઈ બીજા દિવસે આવે કે જાય તો ટિક કાઢો', 'Each person below has their own dates': 'નીચે દરેકની પોતાની તારીખ છે',
  Choose: 'પસંદ કરો', 'no leaving date': 'વિદાય તારીખ નથી', 'Please choose a gender for everyone': 'દરેક માટે સ્ત્રી/પુરુષ પસંદ કરો',

  // ── Part payments, the payment report and finding in Guests
  '{n} less than {n}': '{2} કરતાં {1} ઓછા', 'The other {n}': 'બાકીના {1}', 'They pay later': 'પછી ચૂકવશે', 'It stays on the not paid list, and you’re asked again at check-out': 'બાકીની યાદીમાં રહેશે, અને ચેક આઉટ વખતે ફરી પૂછવામાં આવશે', 'They never have to pay it': 'આ રકમ ક્યારેય ચૂકવવાની નથી',
  '{n} left to pay, {n} is paid already': '{1} ચૂકવવાના બાકી, {2} મળી ગયા છે', 'Save part payment': 'અડધું પેમેન્ટ સેવ કરો', 'Part paid': 'અડધું મળ્યું', 'Still to pay': 'ચૂકવવાના બાકી', 'Pages of this list': 'આ યાદીનાં પેજ',
  'No longer in Rooms': 'હવે રૂમની યાદીમાં નથી', 'Any type': 'કોઈ પણ પ્રકાર', 'Room type': 'રૂમનો પ્રકાર', 'No city matches': 'આવું કોઈ શહેર નથી',
  'Total paid': 'કુલ મળ્યા', 'Still to receive': 'હજી આવવાના', When: 'ક્યારે', 'By building': 'બિલ્ડિંગ પ્રમાણે', 'Paid a part': 'અડધું ચૂકવેલ', 'Paid so far': 'અત્યાર સુધી મળ્યા', 'Guests who owe': 'બાકીવાળા મહેમાન', Number: 'સંખ્યા',
  'At check-out': 'ચેક આઉટ વખતે', 'Guests staying now': 'હાલ રોકાયેલા મહેમાનો', 'On arrival or later': 'આવે ત્યારે કે પછી', 'After check-out': 'ચેક આઉટ પછી', 'Left without paying it all': 'પૂરું ચૂકવ્યા વગર ગયા',
  'Total paid and discounts are for these dates. Still to receive counts every guest who owes, from any date.': 'કુલ મળેલી રકમ અને છૂટ આ તારીખોની છે. હજી આવવાની રકમમાં કોઈ પણ તારીખના બધા બાકીવાળા મહેમાનો ગણાય છે.',
  'No payments in these dates': 'આ તારીખોમાં કોઈ પેમેન્ટ નથી', 'Payments show here once a room has a price. Set it on the Rooms page.': 'કોઈ રૂમનો ભાવ નક્કી કરો પછી પેમેન્ટ અહીં દેખાશે. તે રૂમ પેજ પર નક્કી કરો.',

  Receipt: 'રસીદ',

  // ── The side menu and light or dark
  'Your account': 'તમારું એકાઉન્ટ',
  'Change to light': 'લાઇટ કરો', 'Change to dark': 'ડાર્ક કરો',
  'Make the menu small': 'મેનુ નાનું કરો', 'Show the whole menu': 'આખું મેનુ બતાવો',

  // ── Who did what
  '{n} by cash': '{1} રોકડથી', '{n} by UPI': '{1} UPIથી', 'taken by {a}': 'લેનાર {1}', 'given by {a}': 'આપનાર {1}', 'Last changed by {a}': 'છેલ્લે બદલનાર {1}', 'Added by someone unknown': 'ઉમેરનાર અજાણ', 'Who did what': 'કોણે શું કર્યું',

  // ── The kinds of bedding of an event
  '{n} × {a}': '{1} × {2}', 'What guests have, and what is left to give': 'મહેમાનો પાસે શું છે, અને આપવા માટે શું બાકી છે', 'No bedding for this event': 'આ ઇવેન્ટ માટે પાથરણું નથી', 'Add what you give guests, like mattresses or pillows, in': 'મહેમાનોને જે આપો છો તે, જેમ કે ગાદલાં કે ઓશીકાં, અહીં ઉમેરો:', 'An Owner or Editor can add it in Settings.': 'ઓનર કે એડિટર તેને સેટિંગ્સમાં ઉમેરી શકે.',
  'What you give guests in this event. With nothing here, bookings and check-in don’t ask about bedding.': 'આ ઇવેન્ટમાં મહેમાનોને જે આપો છો તે. અહીં કંઈ ન હોય તો બુકિંગ અને ચેક ઇનમાં પાથરણું પૂછાશે નહીં.', 'New kind of bedding': 'નવું પાથરણું',
  'Please choose another name': 'બીજું નામ પસંદ કરો',

  // ── The lists in Settings
  '{a} isn’t in this event’s bedding. Add it in Settings, or load the page again.': '{1} આ ઇવેન્ટના પાથરણામાં નથી. સેટિંગ્સમાં ઉમેરો, અથવા પેજ ફરી લોડ કરો.',
  '{a} isn’t in this event’s badges. Add it in Settings, or load the page again.': '{1} આ ઇવેન્ટના બેજમાં નથી. સેટિંગ્સમાં ઉમેરો, અથવા પેજ ફરી લોડ કરો.',
  '{a} isn’t in this event’s room types. Add it in Settings, or load the page again.': '{1} આ ઇવેન્ટના રૂમના પ્રકારમાં નથી. સેટિંગ્સમાં ઉમેરો, અથવા પેજ ફરી લોડ કરો.',
  '{a} isn’t in this event’s service kinds. Add it in Settings, or load the page again.': '{1} આ ઇવેન્ટના સેવાના પ્રકારમાં નથી. સેટિંગ્સમાં ઉમેરો, અથવા પેજ ફરી લોડ કરો.',
  'This list can have at most {n} entries': 'આ યાદીમાં વધુમાં વધુ {1} હોઈ શકે', 'This page is out of date. Please load it again.': 'આ પેજ જૂનું છે. ફરી લોડ કરો.', '{a} is no longer in the list. Please load the page again.': '{1} હવે યાદીમાં નથી. પેજ ફરી લોડ કરો.',
  '{a} is used by {a}, so it can’t be removed. You can rename it.': '{1} વપરાય છે ({2}), એટલે કાઢી શકાશે નહીં. તમે નામ બદલી શકો છો.', '{n} lot(s) of stock': 'સ્ટોકના {1} લોટ', '{n} booking(s) and {n} lot(s) of stock': '{1} બુકિંગ અને સ્ટોકના {2} લોટ', '{n} ticket(s)': '{1} ટિકિટ',
  'New bookings and check-in won’t ask for it any more.': 'નવા બુકિંગ અને ચેક-ઇનમાં હવે તે પુછાશે નહીં.',
  'Its stock no longer shows in Services. It comes back if you add the same name again.': 'તેનો સ્ટોક હવે સેવાઓમાં દેખાશે નહીં. એ જ નામ ફરી ઉમેરશો તો પાછો દેખાશે.',
  'Bookings that had it keep it. Services shows it until every guest has given it back.': 'જે બુકિંગમાં તે હતું તેમાં રહેશે. બધા મહેમાન પાછું આપે ત્યાં સુધી સેવાઓમાં દેખાશે.',
  'Used by {a}': 'વપરાય છે: {1}', 'Not used yet': 'હજી વપરાયું નથી', 'One must stay in the list': 'યાદીમાં એક રહેવું જોઈએ', 'Rename {a}': '{1}નું નામ બદલો', 'New name for {a}': '{1} માટે નવું નામ', 'Save the new name of {a}': '{1}નું નવું નામ સેવ કરો', 'Keep the old name': 'જૂનું નામ રાખો', '{a} is now called {a}': '{1}નું નામ હવે {2} છે',
  'added to the lists in Settings': 'સેટિંગ્સની યાદીમાં ઉમેર્યું', 'renamed in Settings': 'સેટિંગ્સમાં નામ બદલ્યું', 'removed from the lists in Settings': 'સેટિંગ્સની યાદીમાંથી કાઢ્યું',

  'Show in the list': 'યાદીમાં બતાવો', Show: 'બતાવો',

  // ── After the last day of an event
  'This event ended on {a}, so nothing in it can be changed': 'આ ઇવેન્ટ {1}ના રોજ પૂરી થઈ, એટલે તેમાં કંઈ બદલી શકાશે નહીં', 'This event has ended, so nothing in it can be changed': 'આ ઇવેન્ટ પૂરી થઈ ગઈ છે, એટલે તેમાં કંઈ બદલી શકાશે નહીં',
  'This event ended on {a}, so you can only look at it.': 'આ ઇવેન્ટ {1}ના રોજ પૂરી થઈ, એટલે તમે ફક્ત જોઈ શકો છો.', 'To change something, move its last day in': 'કંઈ બદલવું હોય તો તેનો છેલ્લો દિવસ અહીં બદલો:',
  'This event ended on {a}, so you can only look at it. An Owner can move its last day in Events.': 'આ ઇવેન્ટ {1}ના રોજ પૂરી થઈ, એટલે તમે ફક્ત જોઈ શકો છો. ઓનર ઇવેન્ટમાં તેનો છેલ્લો દિવસ બદલી શકે છે.',

  // ── One change for many guests
  'Mass action': 'એકસાથે ફેરફાર', 'Close mass action': 'એકસાથે ફેરફાર બંધ કરો', Action: 'કામ', 'Choose an action': 'કામ પસંદ કરો', 'Choose a badge': 'બેજ પસંદ કરો', None: 'કોઈ નહીં', 'Check-out date': 'ચેક આઉટ તારીખ',
  'Tick the guests to change': 'જે મહેમાનો બદલવા હોય તેમના પર ટિક કરો', '{n} guest(s) selected': '{1} મહેમાન પસંદ કર્યા', '{n} guest(s) will change': '{1} મહેમાન બદલાશે',
  '{n} guest(s) will be checked in on {a}': '{2}ના રોજ {1} મહેમાન ચેક ઇન થશે', '{n} guest(s) will be checked in': '{1} મહેમાન ચેક ઇન થશે', '{n} guest(s) will be checked out on {a}': '{2}ના રોજ {1} મહેમાન ચેક આઉટ થશે', '{n} guest(s) will be checked out': '{1} મહેમાન ચેક આઉટ થશે',
  '{n} guest(s) without a reservation stay as they are': 'રિઝર્વેશન વગરના {1} મહેમાન જેમ છે તેમ રહેશે', '{n} guest(s) not staying now stay as they are': 'હમણાં રોકાયેલા નથી એવા {1} મહેમાન જેમ છે તેમ રહેશે', '{n} guest(s) already set that way': '{1} મહેમાન પાસે તે પહેલેથી છે',
  '{n} guest(s) got the badge {a}': '{1} મહેમાનને {2} બેજ મળ્યો', '{n} guest(s) without a badge now': '{1} મહેમાન પાસે હવે બેજ નથી', '{n} guest(s) checked in': '{1} મહેમાન ચેક ઇન થયા', '{n} guest(s) checked out': '{1} મહેમાન ચેક આઉટ થયા',
  'What isn’t paid stays on the not paid list': 'બાકી રકમ બાકીની યાદીમાં રહેશે', 'Their bedding counts as given back': 'તેમનું પાથરણું પાછું આવ્યું ગણાશે',
  'Select everyone on this page': 'આ પેજ પરના બધાને પસંદ કરો', 'Everyone on this page': 'આ પેજ પરના બધા', 'Select all {n}': 'બધા {1} પસંદ કરો', 'Select none': 'પસંદગી કાઢો', 'Select {a}': '{1} ને પસંદ કરો',
  'Please choose what to do': 'શું કરવું છે તે પસંદ કરો', 'Please select at least one guest': 'ઓછામાં ઓછા એક મહેમાન પસંદ કરો', 'Please select at most {n} guests at once': 'એકસાથે વધુમાં વધુ {1} મહેમાન પસંદ કરો', 'Please choose a date': 'તારીખ પસંદ કરો',
  'These guests have that already': 'આ મહેમાનો પાસે તે પહેલેથી છે', 'None of these guests has a reservation to check in': 'આમાંથી કોઈનું ચેક ઇન કરવાનું રિઝર્વેશન નથી', 'None of these guests is staying now': 'આમાંથી કોઈ હમણાં રોકાયેલા નથી', 'These guests arrived after that day: {a}': 'આ મહેમાનો તે દિવસ પછી આવ્યા હતા: {1}',

  // ── Badges of important guests
  Badge: 'બેજ', badge: 'બેજ', 'No badge': 'બેજ નથી', 'Any badge': 'કોઈ પણ બેજ', 'Guest badges': 'મહેમાનના બેજ', 'New badge': 'નવો બેજ', 'No badges for this event': 'આ ઇવેન્ટ માટે બેજ નથી',
  'Marks for important guests in this event, such as VIP. Their room shows the badge, and you’re asked before someone without a badge is added to it. With nothing here, badges don’t show anywhere.': 'આ ઇવેન્ટના ખાસ મહેમાનો માટેની નિશાની, જેમ કે VIP. તેમના રૂમ પર બેજ દેખાશે, અને બેજ વગરની વ્યક્તિને તેમાં ઉમેરતાં પહેલાં પૂછવામાં આવશે. અહીં કંઈ ન હોય તો બેજ ક્યાંય દેખાશે નહીં.',
  'Same badge for everyone': 'બધા માટે એક જ બેજ', 'Untick it to choose one for each person': 'દરેક વ્યક્તિ માટે અલગ પસંદ કરવા ટિક કાઢો', 'Each person below has their own badge': 'નીચે દરેક વ્યક્તિનો પોતાનો બેજ છે',
  'Add them anyway?': 'તોપણ ઉમેરવા છે?', 'Share the room with this guest?': 'આ મહેમાન સાથે રૂમમાં ઉમેરવા છે?',
  'Room {a} is for {a}. Without a badge: {a}': 'રૂમ {1} આમના માટે છે: {2}. બેજ વગર: {3}', '{a} would share room {a} with guests without a badge: {a}': '{1} રૂમ {2}માં બેજ વગરના મહેમાનો સાથે રહેશે: {3}',

  // ── Bedding in lots
  'Add stock': 'સ્ટોક ઉમેરો', 'Edit stock': 'સ્ટોક સુધારો', Stock: 'સ્ટોક', 'Stock added': 'ઉમેરેલો સ્ટોક', 'What you had at first, and each time more came in': 'શરૂઆતમાં જે હતું તે, અને પછી દરેક વખતે આવેલું', 'No stock added yet': 'હજી સ્ટોક ઉમેર્યો નથી', 'Add what you have now. When more comes, add it as the next lot.': 'હાલ જે છે તે ઉમેરો. વધુ આવે ત્યારે તેને નવા લોટ તરીકે ઉમેરો.',
  'First stock': 'પહેલો સ્ટોક', 'Lot {n}': 'લોટ {1}', '{n} in all': 'કુલ {1}', Note: 'નોંધ', 'Note (optional)': 'નોંધ (જરૂરી નથી)', 'Came in on': 'આવ્યાની તારીખ', 'Only what came in this time. It is added to what you have.': 'ફક્ત આ વખતે આવેલું લખો. તે હાલના સ્ટોકમાં ઉમેરાશે.', 'Everything you have now, also what guests have': 'હાલ જે છે તે બધું, મહેમાનો પાસે છે તે પણ',
  '{a} added': '{1} ઉમેરાયા', 'The stock is updated': 'સ્ટોક સુધારાયો', 'The stock is deleted': 'સ્ટોક કાઢી નાખ્યો', 'Delete stock': 'સ્ટોક કાઢી નાખો', 'Delete Lot {n}?': 'લોટ {1} કાઢી નાખવો છે?', 'Delete First stock?': 'પહેલો સ્ટોક કાઢી નાખવો છે?', 'Edit Lot {n}': 'લોટ {1} સુધારો', 'Delete Lot {n}': 'લોટ {1} કાઢી નાખો', 'Edit First stock': 'પહેલો સ્ટોક સુધારો', 'Delete First stock': 'પહેલો સ્ટોક કાઢી નાખો',
  'This takes {a} off your stock.': 'તમારા સ્ટોકમાંથી {1} ઓછા થશે.', 'Please enter how many came in': 'કેટલાં આવ્યાં તે લખો', 'Please choose today or an earlier day': 'આજની કે પહેલાંની તારીખ પસંદ કરો', 'That stock is no longer in the list': 'આ સ્ટોક હવે યાદીમાં નથી',
  'added bedding': 'પાથરણું ઉમેર્યું', 'corrected bedding': 'પાથરણું સુધાર્યું', 'took bedding off the list': 'પાથરણું યાદીમાંથી કાઢ્યું', 'See and change the details': 'વિગત જુઓ અને સુધારો',

  'Did you mean': 'શું તમારો અર્થ આ છે:',

  // ── Phone numbers
  'A phone number has 10 digits': 'ફોન નંબર 10 આંકડાનો હોય છે', 'Please enter your phone number': 'તમારો ફોન નંબર લખો', 'Same phone number for everyone': 'બધા માટે સરખો ફોન નંબર', 'Untick it to add a number for each person': 'દરેકનો અલગ નંબર લખવા ટિક કાઢો', 'Each person below has their own number': 'નીચે દરેકનો પોતાનો નંબર છે',

  // ── Today
  '{n} more reserved': 'બીજા {1} રિઝર્વ', 'Beds free': 'ખાલી બેડ', 'of {n} in open rooms': 'ખુલ્લા રૂમના {1}માંથી', 'To arrive': 'આવવાના', 'To leave': 'જવાના', '{n} late': '{1} મોડા', '{n} overdue': '{1}નો સમય વીત્યો', Arriving: 'આવવાના', 'No one else is due to arrive today': 'આજે બીજું કોઈ આવવાનું નથી', 'No one else is due to leave today': 'આજે બીજું કોઈ જવાનું નથી', 'Everyone has paid': 'બધાએ ચૂકવી દીધું છે',
  '{n} still to come, {n} received today': '{1} આવવાના બાકી, આજે {2} મળ્યા', '{n} still to come, {n} received today ({n} by UPI)': '{1} આવવાના બાકી, આજે {2} મળ્યા (UPIથી {3})', 'Beds by building': 'બિલ્ડિંગ પ્રમાણે બેડ', 'Rooms you add will show here.': 'તમે ઉમેરેલા રૂમ અહીં દેખાશે.', 'Rooms needing repair': 'રિપેર કરવાના રૂમ', 'Open tickets marked High or Critical': 'ઊંચી કે ગંભીર અગત્યની બાકી ટિકિટ', 'None right now.': 'હમણાં કોઈ નથી.',

  // ── Occupancy
  'Bedding: {a}': 'પાથરણું: {1}', 'This room is empty': 'આ રૂમ ખાલી છે', 'This room is closed': 'આ રૂમ બંધ છે', '{n} a guest': 'મહેમાન દીઠ {1}', '{n} of {n} beds taken': '{2}માંથી {1} બેડ ભરેલા', 'Add a guest': 'મહેમાન ઉમેરો', 'still to arrive': 'આવવાના બાકી', 'Rooms shown': 'દેખાતા રૂમ', 'Find a room or guest': 'રૂમ કે મહેમાન શોધો', 'All buildings': 'બધાં બિલ્ડિંગ', 'All types': 'બધા પ્રકાર', 'All cities': 'બધાં શહેર', 'Any occupancy': 'કોઈ પણ સ્થિતિ',
  'Due today or late': 'આજે કે મોડા', 'With reservations': 'રિઝર્વેશનવાળા', 'Show closed rooms': 'બંધ રૂમ બતાવો', 'No room matches these filters': 'આ ફિલ્ટર પ્રમાણે કોઈ રૂમ નથી', 'No rooms yet': 'હજી કોઈ રૂમ નથી', '{n} reserved': '{1} રિઝર્વ', 'Due today': 'આજે', Repair: 'રિપેર',

  // ── Guests
  '{n} booking(s) found': '{1} બુકિંગ મળ્યાં', 'Arrived from': 'આગમન ક્યારથી', 'Arrived until': 'આગમન ક્યાં સુધી', 'Any city': 'કોઈ પણ શહેર', 'Any status': 'કોઈ પણ સ્થિતિ', 'Any kind': 'કોઈ પણ પ્રકાર', 'Any gender': 'સ્ત્રી/પુરુષ બધાં', 'Any payment': 'કોઈ પણ પેમેન્ટ', 'No. {n}': 'નં. {1}', 'still here': 'હજી અહીં છે',
  'Edit {a}’s booking': '{1} નું બુકિંગ સુધારો', 'Delete {a}’s booking': '{1}નું બુકિંગ કાઢી નાખો', 'Delete {a}’s booking?': '{1}નું બુકિંગ કાઢી નાખવું છે?', 'Delete booking': 'બુકિંગ કાઢી નાખો', 'No booking matches': 'આવું કોઈ બુકિંગ નથી', 'No bookings yet': 'હજી કોઈ બુકિંગ નથી', 'The booking is deleted': 'બુકિંગ કાઢી નાખ્યું', 'The booking is updated': 'બુકિંગ સુધારાયું',
  'Booking {n}, room {a}. It leaves Guests and the reports.': 'બુકિંગ {1}, રૂમ {2}. તે મહેમાનો અને રિપોર્ટમાંથી નીકળી જશે.', 'Booking {n}, room {a}. It leaves Guests and the reports, with the {n} that was paid.': 'બુકિંગ {1}, રૂમ {2}. મળેલા {3} સાથે તે મહેમાનો અને રિપોર્ટમાંથી નીકળી જશે.', 'Booking {n}': 'બુકિંગ {1}', 'Added by {a}': 'ઉમેરનાર {1}', 
  Days: 'દિવસ', 'Name, phone or city': 'નામ, ફોન કે શહેર', 

  // ── Reports
  'Arrivals, departures and payments between two dates': 'બે તારીખ વચ્ચેનાં આગમન, વિદાય અને પેમેન્ટ', 'Arrivals, departures and payments': 'આગમન, વિદાય અને પેમેન્ટ', 'Print all': 'બધું પ્રિન્ટ કરો', 'Print “{a}”': '“{1}” પ્રિન્ટ કરો', 'Reserved, still to arrive': 'રિઝર્વ, આવવાના બાકી', 'on any date': 'કોઈ પણ તારીખે', 'Each day': 'દરેક દિવસ', Payments: 'પેમેન્ટ', Received: 'મળ્યા', 'Discount given': 'આપેલી છૂટ', Discount: 'છૂટ', 'Not paid yet': 'હજી બાકી', 'Payments by building': 'બિલ્ડિંગ પ્રમાણે પેમેન્ટ', 'Guests paid': 'ચૂકવનાર મહેમાનો', 'Guests not paid': 'બાકી મહેમાનો',
  
  'By city': 'શહેર પ્રમાણે', 'No one came or left in these dates': 'આ તારીખોમાં કોઈ આવ્યું કે ગયું નથી', 'Reservations by city': 'શહેર પ્રમાણે રિઝર્વેશન', 'Reservations still to arrive': 'આવવાના બાકી રિઝર્વેશન', 'No reservations are waiting': 'કોઈ રિઝર્વેશન બાકી નથી', 'Day by day': 'દિવસ પ્રમાણે', 'Checked in {n}': 'ચેક ઇન {1}', 'Checked out {n}': 'ચેક આઉટ {1}', 'Point at a day for its numbers': 'આંકડા જોવા કોઈ દિવસ પર જાઓ',
  'Bars for {n} days, the busiest with {n}. The table “Day by day” has every number.': '{1} દિવસનો ચાર્ટ, સૌથી વધુ {2}. બધા આંકડા “દિવસ પ્રમાણે” ટેબલમાં છે.',

  // ── Room details
  'Print the list': 'યાદી પ્રિન્ટ કરો', '{n} guest(s) in {n} room(s)': '{2} રૂમમાં {1} મહેમાન', 'Guests by room': 'રૂમ પ્રમાણે મહેમાનો', 'Staying and reserved': 'રોકાયેલા અને રિઝર્વ', 'No one is staying right now': 'હમણાં કોઈ રોકાયેલું નથી', 'Guests in {a}': '{1}ના મહેમાનો',

  // ── Rooms
  'Add room': 'રૂમ ઉમેરો', 'Add a room': 'રૂમ ઉમેરો', 'Room number': 'રૂમ નંબર', 'Price a guest': 'મહેમાન દીઠ ભાવ', 'Price per guest': 'મહેમાન દીઠ ભાવ', 'Edit room {a}': 'રૂમ {1} સુધારો', 'Delete room {a}': 'રૂમ {1} કાઢી નાખો', 'Delete room {a}?': 'રૂમ {1} કાઢી નાખવો છે?', 'Delete room': 'રૂમ કાઢી નાખો', 'Room {a} is deleted': 'રૂમ {1} કાઢી નાખ્યો', 'Room {a} is updated': 'રૂમ {1} સુધારાયો', 'Room {a} is added': 'રૂમ {1} ઉમેરાયો', 'Save room': 'રૂમ સેવ કરો', 'No room matches': 'આવો કોઈ રૂમ નથી',
  'Add your first room to start taking guests.': 'મહેમાનો લેવા પહેલો રૂમ ઉમેરો.', 'Past stays in this room stay in Guests. To stop using it for a while, close it instead.': 'આ રૂમનાં જૂનાં રોકાણ મહેમાનોમાં રહેશે. થોડા સમય માટે ન વાપરવો હોય તો તેને બંધ કરો.', 'The number can’t change, as bookings use it': 'નંબર બદલી શકાતો નથી, કારણ કે બુકિંગમાં વપરાય છે', '{n} beds are taken, so it will show as overbooked': '{1} બેડ ભરેલા છે, એટલે વધુ બુકિંગવાળો દેખાશે',
  'Charge for this room': 'આ રૂમનો ચાર્જ લો', 'Each guest pays once for their stay': 'દરેક મહેમાન આખા રોકાણ માટે એક વાર ચૂકવે છે', 'Guests already in this room who haven’t paid will owe this price too': 'આ રૂમના જે મહેમાનોનું બાકી છે તેમને પણ આ ભાવ લાગશે', 'Open for guests': 'મહેમાનો માટે ખુલ્લો', 'New guests can be added': 'નવા મહેમાનો ઉમેરી શકાય', 'No new guests; people already here stay': 'નવા મહેમાનો નહીં; જે છે તે રહેશે',
  'Copy from another event': 'બીજી ઇવેન્ટમાંથી કૉપી કરો', Event: 'ઇવેન્ટ', 'Its rooms and prices, and the lists in Settings. No guests are copied.': 'તેના રૂમ, ભાવ અને સેટિંગ્સની યાદીઓ. મહેમાનો કૉપી થતા નથી.', 'Copy the staff too': 'સ્ટાફ પણ કૉપી કરો', '{n} room is copied': '{1} રૂમ કૉપી થયો', '{n} rooms are copied': '{1} રૂમ કૉપી થયા', '{n} rooms are copied, with {n} staff': '{1} રૂમ અને {2} સ્ટાફ કૉપી થયા', '{n} room is copied, with {n} staff': '{1} રૂમ અને {2} સ્ટાફ કૉપી થયા',

  // ── Excel files
  'Add rooms from Excel': 'Excelમાંથી રૂમ ઉમેરો', 'Add guests from Excel': 'Excelમાંથી મહેમાનો ઉમેરો', 'Example rooms': 'રૂમનો નમૂનો', 'Example guests': 'મહેમાનોનો નમૂનો', 'Fill in the example file': 'નમૂનાની ફાઇલ ભરો', 'Get the example file': 'નમૂનાની ફાઇલ મેળવો', 'Choose your file': 'તમારી ફાઇલ પસંદ કરો', 'Choose a file': 'ફાઇલ પસંદ કરો', 'Choose another file': 'બીજી ફાઇલ પસંદ કરો',
  'One room on each row. Only the room number and beds must be filled in.': 'દરેક લાઇનમાં એક રૂમ. ફક્ત રૂમ નંબર અને બેડ ભરવા જરૂરી છે.', 'One guest on each row. Only the room number, name and arrival day must be filled in. Give people the same word under Family to keep them together.': 'દરેક લાઇનમાં એક મહેમાન. ફક્ત રૂમ નંબર, નામ અને આગમન તારીખ જરૂરી છે. એક પરિવારના લોકો માટે પરિવાર કૉલમમાં એક જ શબ્દ લખો.',
  'Rooms that are already here': 'જે રૂમ પહેલેથી છે', 'Change them to match the file': 'ફાઇલ પ્રમાણે બદલો', 'Empty cells keep what the room has now': 'ખાલી ખાનામાં રૂમની હાલની માહિતી રહેશે', 'Off: they stay as they are': 'બંધ: જેમ છે તેમ રહેશે', 'When do they come?': 'તેઓ ક્યારે આવશે?', 'Later: reserve beds': 'પછી: બેડ રિઝર્વ કરો', 'They are here now': 'હમણાં અહીં છે',
  '{n} room(s) added': '{1} રૂમ ઉમેરાયા', '{n} guest(s) added': '{1} મહેમાન ઉમેરાયા', '{n} room(s) changed': '{1} રૂમ બદલાયા', '{n} room(s) already here': '{1} રૂમ પહેલેથી હતા', 'That file has no rows under its headings.': 'આ ફાઇલમાં મથાળા નીચે કોઈ લાઇન નથી.', 'Row {n}': 'લાઇન {1}',
  'Nothing was added. Please correct this row in the file, then choose it again.': 'કંઈ ઉમેરાયું નથી. ફાઇલમાં આ લાઇન સુધારો, પછી ફરી પસંદ કરો.', 'Nothing was added. Please correct these {n} rows in the file, then choose it again.': 'કંઈ ઉમેરાયું નથી. ફાઇલમાં આ {1} લાઇન સુધારો, પછી ફરી પસંદ કરો.',
  'Please choose an Excel file that ends in .xlsx. In Excel, use Save as to change an older file.': 'છેડે .xlsx હોય એવી Excel ફાઇલ પસંદ કરો. જૂની ફાઇલ હોય તો Excelમાં Save as કરો.', 'That file couldn’t be read. Please save it again in Excel and try once more.': 'આ ફાઇલ વાંચી શકાઈ નહીં. Excelમાં ફરી સેવ કરીને પ્રયત્ન કરો.', 'The first row needs a column called “{a}”. The example file shows them all.': 'પહેલી લાઇનમાં “{1}” નામની કૉલમ જોઈએ. નમૂનાની ફાઇલમાં બધી કૉલમ છે.',
  'Guest name': 'મહેમાનનું નામ', Family: 'પરિવાર', 'Amount paid': 'ચૂકવેલી રકમ', 'Paid on': 'ચૂકવ્યા તારીખ', 'Taken by': 'લેનાર', In: 'ઇન', Out: 'આઉટ', 'Still to arrive': 'આવવાના બાકી',

  // ── The Requests page
  All: 'બધી',
  'requests': 'વિનંતીઓ',
  'The page where guests ask for a room, and what it asks them': 'મહેમાનો જ્યાં રૂમ માગે છે તે પેજ, અને તેમાં શું પૂછાય છે',
  'Form and link': 'ફોર્મ અને લિંક',
  'Which requests': 'કઈ વિનંતીઓ',
  'No new requests': 'કોઈ નવી વિનંતી નથી',
  'No approved requests': 'કોઈ મંજૂર વિનંતી નથી',
  'No refused requests': 'કોઈ નામંજૂર વિનંતી નથી',
  'No request matches': 'આવી કોઈ વિનંતી નથી',
  'Turn the page on under Form and link, then share its link.': '‘ફોર્મ અને લિંક’માં પેજ ચાલુ કરો, પછી તેની લિંક મોકલો.',
  'Share by email': 'ઈમેલથી મોકલો',
  'Questions on the form': 'ફોર્મ પરના પ્રશ્નો',
  'Name, gender, phone and arrival day are always asked, because a booking needs them.': 'નામ, સ્ત્રી/પુરુષ, ફોન અને આગમન તારીખ હંમેશાં પૂછાય છે, કારણ કે બુકિંગ માટે તે જરૂરી છે.',
  'Leaving date': 'વિદાય તારીખ',
  'Hide': 'છુપાવો',
  'Optional': 'મરજિયાત',
  'Required': 'ફરજિયાત',
  'Guests say who is a child': 'મહેમાનો જણાવશે કે બાળક કોણ છે',
  'Off: everyone counts as an adult': 'બંધ: બધા પુખ્ત ગણાશે',
  'Family members': 'પરિવારના સભ્યો',
  'One person can ask for the whole family': 'એક વ્યક્તિ આખા પરિવાર માટે માગી શકે',
  'Off: each person sends their own request': 'બંધ: દરેક વ્યક્તિ પોતાની વિનંતી મોકલશે',
  'Note at the top of the form (optional)': 'ફોર્મની ઉપરની નોંધ (મરજિયાત)',
  'Note at the top of the form': 'ફોર્મની ઉપરની નોંધ',
  'Save form': 'ફોર્મ સેવ કરો',
  'The form is saved': 'ફોર્મ સેવ થયું',
  'What should we know?': 'અમને શું જણાવવું છે?',
  '{n} waiting': '{1} રાહ જુએ છે',
  'Only an Owner can change the request form': 'ફક્ત ઓનર વિનંતીનું ફોર્મ બદલી શકે',
  'Please send one request for each person': 'દરેક વ્યક્તિ માટે અલગ વિનંતી મોકલો',
  'Please choose the day you leave': 'તમે ક્યારે જશો તે તારીખ પસંદ કરો',
  'Please enter your city': 'તમારું શહેર લખો',
  'Please fill in what we should know': 'અમને શું જણાવવું છે તે લખો',

  // ── Beds by date
  'Count beds by date': 'તારીખ પ્રમાણે બેડ ગણો', 'Beds are counted by date now': 'હવે બેડ તારીખ પ્રમાણે ગણાય છે', 'Every booking takes a bed right away now': 'હવે દરેક બુકિંગ તરત જ બેડ રોકે છે',
  'A bed is taken only on the days of the booking, and is free again on the day the guest leaves. Occupancy lets you choose a day.': 'બેડ ફક્ત બુકિંગના દિવસોમાં જ ભરેલો ગણાય છે, અને મહેમાન જાય તે દિવસે ફરી ખાલી થાય છે. ઓક્યુપન્સીમાં તમે દિવસ પસંદ કરી શકો છો.',
  'Off: every guest and reservation takes a bed right away, whatever their dates are': 'બંધ: દરેક મહેમાન અને રિઝર્વેશન તરત જ બેડ રોકે છે, તારીખ ગમે તે હોય',
  'Only an Owner can change how beds are counted': 'બેડ કેવી રીતે ગણાય તે ફક્ત ઓનર બદલી શકે',
  'Beds on': 'બેડ આ તારીખે', 'This room is empty on this day': 'આ દિવસે આ રૂમ ખાલી છે', 'On other days': 'બીજા દિવસોમાં', '{n} more on other days': 'બીજા દિવસોમાં વધુ {1}', '{n} of {n} beds taken on {a}': '{3}એ {2}માંથી {1} બેડ ભરેલા',
  '{n} for each guest, {n} of {n} beds taken on {a}': 'દરેક મહેમાનના {1}, {4}એ {3}માંથી {2} બેડ ભરેલા', 'No charge, {n} of {n} beds taken on {a}': 'મફત, {3}એ {2}માંથી {1} બેડ ભરેલા',
  '{n} for each guest, {n} of {n} beds taken on {a}, so you’ll be asked before adding more': 'દરેક મહેમાનના {1}, {4}એ {3}માંથી {2} બેડ ભરેલા, એટલે વધુ ઉમેરતાં પહેલાં પૂછવામાં આવશે', 'No charge, {n} of {n} beds taken on {a}, so you’ll be asked before adding more': 'મફત, {3}એ {2}માંથી {1} બેડ ભરેલા, એટલે વધુ ઉમેરતાં પહેલાં પૂછવામાં આવશે',
  'Room {a} has {n} free beds for {n} people on {a}': '{4}એ રૂમ {1}માં {3} લોકો માટે {2} બેડ ખાલી છે', 'Room {a} is full on {a} ({n} of {n} beds taken)': '{2}એ રૂમ {1} ભરેલો છે ({4}માંથી {3} બેડ ભરેલા)',

  // ── All requests in one table, and how a family is related
  'Relation to you': 'તમારી સાથે સંબંધ', Relation: 'સંબંધ', Husband: 'પતિ', Wife: 'પત્ની', Father: 'પિતા', Mother: 'માતા', Son: 'પુત્ર', Daughter: 'પુત્રી', Brother: 'ભાઈ', Sister: 'બહેન',
  Grandfather: 'દાદા/નાના', Grandmother: 'દાદી/નાની', Grandson: 'પૌત્ર/દોહિત્ર', Granddaughter: 'પૌત્રી/દોહિત્રી', 'Other relative': 'અન્ય સંબંધી', Friend: 'મિત્ર',
  'Please choose how {a} is related to you': '{1} સાથે તમારો સંબંધ પસંદ કરો', 'No city': 'શહેર નથી', Arrives: 'આગમન', Leaves: 'વિદાય', 'See {a}’s request': '{1} ની વિનંતી જુઓ', 'Would like {a}': '{1} જોઈએ છે',
  '{n} request(s), {n} people': '{1} વિનંતી, {2} લોકો', '{n} request(s), 1 person': '{1} વિનંતી, 1 વ્યક્તિ',

  'from {a}': '{1} થી', 'until {a}': '{1} સુધી', People: 'લોકો', Children: 'બાળકો', Others: 'અન્ય', Export: 'એક્સપોર્ટ', 'Export requests': 'વિનંતીઓ એક્સપોર્ટ કરો', PDF: 'PDF', Totals: 'કુલ સંખ્યા', 'All requests': 'બધી વિનંતીઓ', 'Family member': 'પરિવારના સભ્ય', 'Made on': 'બનાવ્યું',
  'The file is in your downloads': 'ફાઇલ તમારા ડાઉનલોડ્સમાં છે', 'Only what the filters show:': 'ફક્ત ફિલ્ટર બતાવે છે તે:', 'Every request, as no filter is on': 'બધી વિનંતીઓ, કારણ કે કોઈ ફિલ્ટર નથી', 'The PDF couldn’t be made': 'PDF બની શકી નહીં',
  'The file holds names and phone numbers, so send it only to someone who needs them.': 'ફાઇલમાં નામ અને ફોન નંબર છે, એટલે જેને જરૂર હોય તેને જ મોકલો.',
  'Dates are for': 'તારીખ શેની', 'From date': 'તારીખથી', 'To date': 'તારીખ સુધી', 'Clear filters': 'ફિલ્ટર કાઢો', 'Family of {a}': '{1}નો પરિવાર', 'Open the family': 'પરિવાર ખોલો', 'Close the family': 'પરિવાર બંધ કરો', 'Main guest': 'મુખ્ય મહેમાન', ' of {n}': ' / {1}',

  // ── Questions of the Owner's own
  'Your own questions': 'તમારા પોતાના પ્રશ્નો', 'The answers show with the request, and go into the notes of the booking.': 'જવાબો વિનંતી સાથે દેખાય છે, અને બુકિંગની નોંધમાં ઉમેરાય છે.',
  Question: 'પ્રશ્ન', 'Question {n}': 'પ્રશ્ન {1}', 'Remove question {n}': 'પ્રશ્ન {1} કાઢો', 'Add a question': 'પ્રશ્ન ઉમેરો', 'How will you travel here?': 'તમે અહીં કેવી રીતે આવશો?', 'Like: Car, Bus, Train': 'જેમ કે: કાર, બસ, ટ્રેન',
  'Answers to choose from (optional)': 'પસંદ કરવાના જવાબો (મરજિયાત)', 'Put a comma between them. Leave it empty to let guests write their own answer.': 'વચ્ચે અલ્પવિરામ મૂકો. મહેમાનો પોતે જવાબ લખે તે માટે ખાલી રાખો.', 'Choose an answer': 'જવાબ પસંદ કરો', Answers: 'જવાબો', '{a} (optional)': '{1} (મરજિયાત)',
  'The form can have at most {n} questions of your own': 'ફોર્મમાં તમારા વધુમાં વધુ {1} પ્રશ્નો હોઈ શકે', 'Please write every question, or remove the empty one': 'દરેક પ્રશ્ન લખો, અથવા ખાલી પ્રશ્ન કાઢી નાખો',
  '{a}: give at least 2 answers to choose from, or none': '{1}: પસંદ કરવા ઓછામાં ઓછા 2 જવાબ આપો, અથવા એક પણ નહીં', '{a}: give at most 12 answers to choose from': '{1}: પસંદ કરવા વધુમાં વધુ 12 જવાબ આપો', '{a} is on the form twice': '{1} ફોર્મમાં બે વાર છે',
  'Please answer this question: {a}': 'આ પ્રશ્નનો જવાબ આપો: {1}', 'Please choose one of the answers: {a}': 'આપેલા જવાબોમાંથી એક પસંદ કરો: {1}',

  // ── Backup
  'It’s time for a new backup': 'નવો બેકઅપ લેવાનો સમય થયો છે', 'This event has no backup yet': 'આ ઇવેન્ટનો હજી બેકઅપ નથી', 'One Excel file keeps its guests, rooms and payments safe with you.': 'એક Excel ફાઇલમાં તેના મહેમાનો, રૂમ અને પેમેન્ટ તમારી પાસે સુરક્ષિત રહે છે.',
  'The last one is from {a}. A new one keeps everything since then too.': 'છેલ્લો બેકઅપ {1}નો છે. નવામાં ત્યાર પછીનું બધું પણ રહેશે.', 'saved a backup of': 'નો બેકઅપ સેવ કર્યો',
  Backup: 'બેકઅપ', 'Save a backup': 'બેકઅપ સેવ કરો', '{a} backup': '{1} બેકઅપ', 'The backup of {a} is in your downloads': '{1}નો બેકઅપ તમારા ડાઉનલોડ્સમાં છે',
  'Keep a copy first. It holds everything in one Excel file, but the site can’t load an event back from it.': 'પહેલાં એક કૉપી રાખો. તેમાં બધું એક જ Excel ફાઇલમાં હોય છે, પણ સાઇટ તેમાંથી ઇવેન્ટ પાછી લાવી શકતી નથી.',
  'Saved on': 'સેવ કર્યા તારીખ', Details: 'વિગત', 'Added on': 'ઉમેર્યા તારીખ', 'Added by': 'ઉમેરનાર', 'Asked on': 'વિનંતી તારીખ', 'Handled by': 'જવાબ આપનાર', 'Reported on': 'નોંધ્યા તારીખ',

  // ── Guest pass
  'Your guest pass': 'તમારો મહેમાન પાસ', 'Your guest pass · Loyadham Utara': 'તમારો મહેમાન પાસ · લોયાધામ ઉતારા', 'Show this code at the desk when you arrive. One code is enough for everyone in your booking.': 'આવો ત્યારે ડેસ્ક પર આ કોડ બતાવો. તમારા બુકિંગના બધા લોકો માટે એક જ કોડ પૂરતો છે.', 'Your pass code': 'તમારા પાસનો કોડ',
  'Take a screenshot now, so you have it without internet too.': 'હમણાં જ સ્ક્રીનશોટ લઈ લો, જેથી ઇન્ટરનેટ વગર પણ કોડ તમારી પાસે રહે.', 'This link isn’t complete. Please open it again from your message.': 'આ લિંક અધૂરી છે. તમારા મેસેજમાંથી ફરી ખોલો.', 'Your pass. Open it and show the code at the desk when you arrive:': 'તમારો પાસ. તેને ખોલીને આવો ત્યારે ડેસ્ક પર કોડ બતાવો:',
  'Scan pass': 'પાસ સ્કેન કરો', 'Scan a guest pass': 'મહેમાનનો પાસ સ્કેન કરો', 'Point the camera at the code on the guest’s phone': 'મહેમાનના ફોન પરના કોડ સામે કેમેરા રાખો', 'Choose a picture': 'ફોટો પસંદ કરો', 'What the camera sees': 'કેમેરામાં જે દેખાય છે', 'Starting the camera': 'કેમેરા ચાલુ થાય છે',
  'That code isn’t a guest pass': 'આ કોડ મહેમાન પાસ નથી', 'No code was found in that picture': 'આ ફોટામાં કોઈ કોડ મળ્યો નહીં', 'That picture couldn’t be read. Please choose another one.': 'આ ફોટો વાંચી શકાયો નહીં. બીજો પસંદ કરો.', 'No camera was found. Choose a picture of the pass instead.': 'કેમેરા મળ્યો નહીં. તેના બદલે પાસનો ફોટો પસંદ કરો.',
  'The camera is blocked for this site. Allow it in your browser’s settings, or choose a picture of the pass.': 'આ સાઇટ માટે કેમેરા બંધ છે. બ્રાઉઝરના સેટિંગ્સમાં મંજૂરી આપો, અથવા પાસનો ફોટો પસંદ કરો.', 'Another app is using the camera. Close it and try again, or choose a picture of the pass.': 'બીજી એપ કેમેરા વાપરે છે. તેને બંધ કરીને ફરી પ્રયત્ન કરો, અથવા પાસનો ફોટો પસંદ કરો.',
  'Guest pass': 'મહેમાન પાસ', 'Already checked in': 'ચેક ઇન થઈ ગયું છે', 'Already checked out': 'ચેક આઉટ થઈ ગયું છે', 'This booking was cancelled': 'આ બુકિંગ રદ થયું હતું', 'This pass isn’t from this event, or its booking was deleted': 'આ પાસ આ ઇવેન્ટનો નથી, અથવા તેનું બુકિંગ કાઢી નંખાયું છે', 'They are expected on {a}, not today.': 'તેમનું આગમન {1} છે, આજે નહીં.',

  // ── Events
  'Each event has its own rooms, guests, staff, services, reports and settings': 'દરેક ઇવેન્ટના પોતાના રૂમ, મહેમાનો, સ્ટાફ, સેવાઓ, રિપોર્ટ અને સેટિંગ્સ છે', 'The events you’re in': 'તમે જે ઇવેન્ટમાં છો', 'Add event': 'ઇવેન્ટ ઉમેરો', 'Add an event': 'ઇવેન્ટ ઉમેરો', 'Add your first event': 'પહેલી ઇવેન્ટ ઉમેરો', 'Give it a name and a place, then add its rooms and people.': 'નામ અને સ્થળ લખો, પછી રૂમ અને લોકો ઉમેરો.', 'Running now': 'હમણાં ચાલુ', Upcoming: 'આવનારી', Past: 'થઈ ગયેલી',
  Staying: 'રોકાયેલા', 'received, {n} not paid yet': 'મળ્યા, {1} હજી બાકી', received: 'મળ્યા', 'Go to Today': 'આજ પર જાઓ', 'Open event': 'ઇવેન્ટ ખોલો', 'Edit {a}': '{1} સુધારો', 'Delete {a}': '{1} કાઢી નાખો', 'Delete {a}?': '{1} કાઢી નાખવી છે?', 'Event name': 'ઇવેન્ટનું નામ', Place: 'સ્થળ', 'First day': 'પહેલો દિવસ', 'Last day': 'છેલ્લો દિવસ',
  'Start with no rooms': 'રૂમ વગર શરૂ કરો', 'Copy from {a}': '{1}માંથી કૉપી કરો', 'With their prices, and the lists in Settings. No guests are copied.': 'ભાવ અને સેટિંગ્સની યાદીઓ સાથે. મહેમાનો કૉપી થતા નથી.', 'Edit event': 'ઇવેન્ટ સુધારો', 'Save event': 'ઇવેન્ટ સેવ કરો', '{a} is ready, with the copied rooms': '{1} તૈયાર છે, કૉપી કરેલા રૂમ સાથે', '{a} is ready. Add its rooms first.': '{1} તૈયાર છે. પહેલાં તેના રૂમ ઉમેરો.',
  'This deletes {a} and {a}, with the event’s guests, staff, services, reports and settings. It can’t be undone. People keep their sign-in, but lose their place in this event.': 'આનાથી {1} અને {2} કાઢી નંખાશે, સાથે ઇવેન્ટના મહેમાનો, સ્ટાફ, સેવાઓ, રિપોર્ટ અને સેટિંગ્સ પણ. આ પાછું લાવી શકાતું નથી. લોકોનું સાઇન ઇન રહેશે, પણ આ ઇવેન્ટમાં નહીં રહે.', 'Type “{a}” to delete it': 'કાઢી નાખવા “{1}” લખો', 'Delete event': 'ઇવેન્ટ કાઢી નાખો',
  'Change event': 'ઇવેન્ટ બદલો', 'You’re now in {a}': 'હવે તમે {1}માં છો', 'Manage events': 'ઇવેન્ટ સંભાળો', 'See my events': 'મારી ઇવેન્ટ જુઓ',
  '{a} is updated': '{1} સુધારાયું', '{a} is added': '{1} ઉમેરાયું', '{a} is deleted': '{1} કાઢી નાખ્યું', '{a} is removed': '{1} કાઢ્યું', 'Remove {a}': '{1} કાઢો', 'Remove {a}?': '{1}ને કાઢવા છે?',

  // ── Services: repairs and bedding
  'Kind of service': 'સેવાનો પ્રકાર', Repairs: 'રિપેર', Bedding: 'પાથરણું', 'New ticket': 'નવી ટિકિટ', 'Repairs and cleaning for the rooms': 'રૂમનું રિપેર અને સફાઈ', 'Show tickets': 'ટિકિટ બતાવો', 'All open': 'બધી બાકી', Reported: 'નોંધાયેલી', 'In process': 'કામ ચાલુ', 'In Process': 'કામ ચાલુ', Completed: 'પૂરું', 'Nothing needs fixing': 'કંઈ રિપેર કરવાનું નથી', 'No tickets here': 'અહીં કોઈ ટિકિટ નથી', 'Not assigned': 'કોઈને સોંપેલ નથી', 'Reported {a}': 'નોંધાયું {1}', 'Edit the ticket for {a}': '{1}ની ટિકિટ સુધારો', 'Delete the ticket for {a}': '{1}ની ટિકિટ કાઢી નાખો', 'Delete this ticket?': 'આ ટિકિટ કાઢી નાખવી છે?', 'The ticket is deleted': 'ટિકિટ કાઢી નાખી', 'The ticket is updated': 'ટિકિટ સુધારાઈ', 'The ticket is added': 'ટિકિટ ઉમેરાઈ', 'Edit ticket': 'ટિકિટ સુધારો', 'Save ticket': 'ટિકિટ સેવ કરો',
  'What’s wrong?': 'શું તકલીફ છે?', Priority: 'અગત્ય', Low: 'ઓછી', Medium: 'મધ્યમ', High: 'ઊંચી', Critical: 'ગંભીર', 'High and Critical mark the room': 'ઊંચી અને ગંભીર રૂમ પર દેખાશે', 'Reported by': 'નોંધાવનાર', 'Your name if left empty': 'ખાલી રાખો તો તમારું નામ', 'Assigned to': 'કોને સોંપ્યું', 'Work started': 'કામ શરૂ', 'Work finished': 'કામ પૂરું', Comments: 'ટિપ્પણી', Electrical: 'ઇલેક્ટ્રિક', Plumbing: 'પ્લમ્બિંગ', Furniture: 'ફર્નિચર', Cleaning: 'સફાઈ', General: 'જનરલ',
  'more given than you have': 'છે તેના કરતાં વધુ અપાયાં', 'left of {n}': '{1}માંથી બાકી', 'with guests': 'મહેમાનો પાસે', '{n} with guests, {n} not returned': '{1} મહેમાનો પાસે, {2} પાછાં નથી આવ્યાં', '{n} not returned': '{1} પાછાં નથી આવ્યાં',
  'Guests who left without giving everything back': 'બધું પાછું આપ્યા વગર ગયેલા મહેમાનો', 'Everything has come back': 'બધું પાછું આવી ગયું છે', 'Mark as returned': 'પાછું મળ્યું', '{a} back from {a}': '{2} પાસેથી {1} પાછું મળ્યું',

  // ── Staff
  'Who to call. Sign-ins for this site are on the Users page.': 'કોને ફોન કરવો. આ સાઇટનાં સાઇન ઇન યુઝર પેજ પર છે.', 'Add person': 'વ્યક્તિ ઉમેરો', 'Add a person': 'વ્યક્તિ ઉમેરો', 'Name or job': 'નામ કે કામ', 'All departments': 'બધા વિભાગ', 'No one matches': 'આવું કોઈ નથી', 'No staff yet': 'હજી કોઈ સ્ટાફ નથી', Job: 'કામ', Department: 'વિભાગ', Shift: 'શિફ્ટ', 'Joined on': 'જોડાયા તારીખ', '{a} shift': '{1}ની શિફ્ટ', Morning: 'સવાર', Evening: 'સાંજ', Night: 'રાત', Active: 'હાજર', 'On Leave': 'રજા પર', 'On leave': 'રજા પર', 'Off Duty': 'ડ્યુટી પર નથી', 'Off duty': 'ડ્યુટી પર નથી',
  'This removes them from the staff list only. Their sign-in, if they have one, stays until you delete it on Users.': 'આનાથી ફક્ત સ્ટાફની યાદીમાંથી નીકળશે. તેમનું સાઇન ઇન હોય તો યુઝર પેજ પર કાઢો ત્યાં સુધી રહેશે.', 'Front Office': 'ફ્રન્ટ ઓફિસ', Management: 'મેનેજમેન્ટ', Housekeeping: 'હાઉસકીપિંગ', Kitchen: 'રસોડું', Security: 'સિક્યુરિટી', Engineering: 'એન્જિનિયરિંગ', Volunteer: 'સ્વયંસેવક',

  // ── Users
  Owner: 'ઓનર', Editor: 'એડિટર', Viewer: 'વ્યૂઅર', Role: 'રોલ', 'Role here': 'અહીંનો રોલ', 'Can open': 'ખોલી શકે', 'Add user': 'યુઝર ઉમેરો', 'Add a user': 'યુઝર ઉમેરો', 'Save user': 'યુઝર સેવ કરો', 'Who can open {a}, and what they can do there': '{1} કોણ ખોલી શકે અને ત્યાં શું કરી શકે', '(you)': '(તમે)', 'Also in {a}': '{1}માં પણ', 'Sets a new password at the next sign-in': 'હવે પછીના સાઇન ઇન વખતે નવો પાસવર્ડ રાખશે', 'Every event': 'બધી ઇવેન્ટ', 'Every page': 'બધાં પેજ', 'Settings only': 'ફક્ત સેટિંગ્સ',
  'Can use the pages below, change rooms and staff, and edit or delete bookings': 'નીચેનાં પેજ વાપરી શકે, રૂમ અને સ્ટાફ બદલી શકે, બુકિંગ સુધારી કે કાઢી શકે', 'Can use the pages below, but can’t change rooms, staff or past bookings': 'નીચેનાં પેજ વાપરી શકે, પણ રૂમ, સ્ટાફ કે જૂનાં બુકિંગ બદલી ન શકે', 'Not in this event': 'આ ઇવેન્ટમાં નથી', 'They have a sign-in, but can’t see this event': 'સાઇન ઇન છે, પણ આ ઇવેન્ટ જોઈ શકતા નથી', 'in {a}': '{1}માં', 'Add to this event': 'આ ઇવેન્ટમાં ઉમેરો', 'Delete {a}’s sign-in': '{1}નું સાઇન ઇન કાઢી નાખો', 'Delete {a}’s sign-in?': '{1}નું સાઇન ઇન કાઢી નાખવું છે?', 'Delete sign-in': 'સાઇન ઇન કાઢી નાખો',
  'Choose at least one event': 'ઓછામાં ઓછી એક ઇવેન્ટ પસંદ કરો', 'First password': 'પહેલો પાસવર્ડ', 'Test users don’t use it: you pick them on the sign-in page': 'ટેસ્ટ યુઝરને તેની જરૂર નથી: સાઇન ઇન પેજ પર પસંદ કરો', 'Leave empty to keep the present one': 'હાલનો રાખવા ખાલી છોડો', 'At least 8 characters. Tell it to them yourself.': 'ઓછામાં ઓછા 8 અક્ષર. તેમને તમે જાતે જણાવો.', 'Ask for a new password at the next sign-in': 'હવે પછીના સાઇન ઇન વખતે નવો પાસવર્ડ માગો', 'You’re an Owner, so you have every event and page.': 'તમે ઓનર છો, એટલે બધી ઇવેન્ટ અને પેજ તમારાં છે.', 'The admin: every event, every page, and adding events and users': 'એડમિન: બધી ઇવેન્ટ, બધાં પેજ, અને ઇવેન્ટ તથા યુઝર ઉમેરવા',
  'Events they can open': 'કઈ ઇવેન્ટ ખોલી શકે', 'Tick each event, then choose their role and pages in it': 'ઇવેન્ટ પર ટિક કરો, પછી તેમાં રોલ અને પેજ પસંદ કરો', 'Rights in {a}': '{1}માં હક', 'They’re signed out at once and lose every event.': 'તેઓ તરત સાઇન આઉટ થશે અને કોઈ ઇવેન્ટ નહીં રહે.', 'They can’t see {a} any more, but keep their sign-in and any other events.': 'તેઓ હવે {1} જોઈ નહીં શકે, પણ તેમનું સાઇન ઇન અને બીજી ઇવેન્ટ રહેશે.', '{a} The bookings they made stay.': '{1} તેમણે કરેલાં બુકિંગ રહેશે.', 'Delete their sign-in too': 'તેમનું સાઇન ઇન પણ કાઢી નાખો', 'Remove {a} from this event?': '{1}ને આ ઇવેન્ટમાંથી કાઢવા છે?', '{a} can’t sign in any more': '{1} હવે સાઇન ઇન નહીં કરી શકે', '{a} is no longer in {a}': '{1} હવે {2}માં નથી',
  occupancy: 'રૂમની સ્થિતિ', bookings: 'બુકિંગ', services: 'સેવાઓ', reports: 'રિપોર્ટ', 'room details': 'રૂમની વિગત', events: 'ઇવેન્ટ',

  // ── Settings
  Language: 'ભાષા', Appearance: 'દેખાવ', 'Only for this device': 'ફક્ત આ ડિવાઇસ માટે', 'Same as device': 'ડિવાઇસ પ્રમાણે', Light: 'લાઇટ', Dark: 'ડાર્ક', 'Room types': 'રૂમના પ્રકાર', 'The choices when you add a room in this event': 'આ ઇવેન્ટમાં રૂમ ઉમેરતી વખતના વિકલ્પો', 'Service kinds': 'સેવાના પ્રકાર', 'The choices when you add a ticket in this event': 'આ ઇવેન્ટમાં ટિકિટ ઉમેરતી વખતના વિકલ્પો', 'New {a}': 'નવો {1}', 'room type': 'રૂમનો પ્રકાર', kind: 'પ્રકાર', '{a} is already in the list': '{1} યાદીમાં પહેલેથી છે',
  'UPI payments': 'UPI પેમેન્ટ', 'Guests pay to this UPI ID in this event. The desk shows them a QR code with the exact amount.': 'આ ઇવેન્ટમાં મહેમાનો આ UPI ID પર ચૂકવે છે. ડેસ્ક તેમને ચોક્કસ રકમનો QR કોડ બતાવે છે.', 'UPI ID': 'UPI ID', 'name@bank': 'name@bank', 'Name on the account': 'એકાઉન્ટ પરનું નામ', 'Save UPI ID': 'UPI ID સેવ કરો', 'The UPI ID is saved': 'UPI ID સેવ થયું', 'The UPI ID is removed': 'UPI ID કાઢ્યું', 'Test QR code for ₹1': '₹1નો ટેસ્ટ QR કોડ', 'Check it once: scan this with your phone. It should show your account and ₹1.': 'એક વાર તપાસો: તમારા ફોનથી સ્કેન કરો. તમારું એકાઉન્ટ અને ₹1 દેખાવા જોઈએ.',
  Activity: 'પ્રવૃત્તિ', 'Who changed what in this event, newest first': 'આ ઇવેન્ટમાં કોણે શું બદલ્યું, નવું પહેલાં', Someone: 'કોઈક', 'Nothing has changed yet.': 'હજી કંઈ બદલાયું નથી.',
  'made a reservation': 'રિઝર્વેશન કર્યું', 'cancelled a reservation': 'રિઝર્વેશન રદ કર્યું', 'took a payment from': 'પેમેન્ટ લીધું', 'edited a booking': 'બુકિંગ સુધાર્યું', 'deleted a booking': 'બુકિંગ કાઢી નાખ્યું', 'added room': 'રૂમ ઉમેર્યો', 'edited room': 'રૂમ સુધાર્યો', 'deleted room': 'રૂમ કાઢી નાખ્યો', 'added a ticket for': 'ટિકિટ ઉમેરી', 'edited a ticket for': 'ટિકિટ સુધારી', 'deleted a ticket for': 'ટિકિટ કાઢી નાખી', 'added staff': 'સ્ટાફ ઉમેર્યો', 'edited staff': 'સ્ટાફ સુધાર્યો', 'removed staff': 'સ્ટાફ કાઢ્યો', 'added user': 'યુઝર ઉમેર્યો', 'edited user': 'યુઝર સુધાર્યો', 'added to the event': 'ઇવેન્ટમાં ઉમેર્યા', 'removed from the event': 'ઇવેન્ટમાંથી કાઢ્યા', 'deleted the sign-in of': 'સાઇન ઇન કાઢી નાખ્યું',
  'took bedding back from': 'પાથરણું પાછું લીધું', 'copied rooms from': 'રૂમ કૉપી કર્યા', 'opened the request link': 'વિનંતીની લિંક ચાલુ કરી', 'closed the request link': 'વિનંતીની લિંક બંધ કરી', 'approved the request of': 'વિનંતી મંજૂર કરી', 'refused the request of': 'વિનંતી નામંજૂર કરી', 'added event': 'ઇવેન્ટ ઉમેરી', 'edited event': 'ઇવેન્ટ સુધારી', 'deleted event': 'ઇવેન્ટ કાઢી નાખી', 'changed their password': 'પોતાનો પાસવર્ડ બદલ્યો', 'changed the settings': 'સેટિંગ્સ બદલ્યાં',

  // ── What the server answers
  'Can’t reach the server. Please try again.': 'સર્વર સુધી પહોંચાતું નથી. ફરી પ્રયત્ન કરો.', 'You’re offline. Check your connection and try again.': 'તમે ઓફલાઇન છો. ઇન્ટરનેટ તપાસીને ફરી પ્રયત્ન કરો.', 'The server gave an answer this site can’t read.': 'સર્વરનો જવાબ વાંચી શકાયો નહીં.', 'Something went wrong on the server. Please try again.': 'સર્વર પર કંઈક ભૂલ થઈ. ફરી પ્રયત્ન કરો.', 'The server couldn’t read that request': 'સર્વર આ વાંચી શક્યું નહીં', 'That is too much to send at once': 'એકસાથે મોકલવા માટે આ બહુ વધારે છે', 'Not found': 'મળ્યું નહીં', 'Please load the site again': 'સાઇટ ફરી લોડ કરો',
  'You don’t have permission to do that': 'તમને આ કરવાની પરવાનગી નથી', 'You don’t have access to that event': 'તમે આ ઇવેન્ટ ખોલી શકતા નથી', 'Please change your password first': 'પહેલાં તમારો પાસવર્ડ બદલો', 'Please sign in again': 'ફરી સાઇન ઇન કરો', 'Please enter your email and password': 'ઈમેલ અને પાસવર્ડ લખો', 'That email or password is not right': 'ઈમેલ અથવા પાસવર્ડ ખોટો છે', 'Your current password is not right': 'તમારો હાલનો પાસવર્ડ ખોટો છે', 'Please choose a password you haven’t used here': 'પહેલાં અહીં ન વાપર્યો હોય એવો પાસવર્ડ રાખો', 'Too many wrong passwords. Try again in {n} minute(s).': 'ઘણી વાર ખોટો પાસવર્ડ નાખ્યો. {1} મિનિટ પછી પ્રયત્ન કરો.',
  'The password needs at least 8 characters': 'પાસવર્ડમાં ઓછામાં ઓછા 8 અક્ષર જોઈએ', 'The password can have at most 72 characters': 'પાસવર્ડમાં વધુમાં વધુ 72 અક્ષર ચાલે', 'That {a} no longer exists': 'આ {1} હવે નથી', 'That was just deleted. Please load the page again.': 'આ હમણાં જ કાઢી નંખાયું. પેજ ફરી લોડ કરો.', ticket: 'ટિકિટ', 'staff member': 'સ્ટાફ', booking: 'બુકિંગ', event: 'ઇવેન્ટ', user: 'યુઝર', request: 'વિનંતી',
  '{a} must be a whole number from 0 to {n}': '{1} 0 થી {2} સુધીની પૂરી સંખ્યા હોવી જોઈએ', '{a} must be in whole rupees, up to {n}': '{1} પૂરા રૂપિયામાં હોવી જોઈએ, વધુમાં વધુ {2}', '{a} must be one of: {a}': '{1} આમાંથી એક હોવું જોઈએ: {2}', '{a} is not a valid date': '{1} સાચી તારીખ નથી', 'The check-in date': 'ચેક ઇન તારીખ', 'The check-out date': 'ચેક આઉટ તારીખ', 'The arrival date': 'આગમન તારીખ', 'The departure date': 'વિદાય તારીખ', 'The amount received': 'મળેલી રકમ', 'The price': 'કિંમત', 'The start date': 'શરૂની તારીખ', 'The end date': 'પૂરું થવાની તારીખ', 'The report date': 'નોંધ્યા તારીખ', 'The joining date': 'જોડાયા તારીખ', 'The first day': 'પહેલો દિવસ', 'The last day': 'છેલ્લો દિવસ', 'Booking type': 'બુકિંગનો પ્રકાર',
  'The departure date is before the arrival date': 'વિદાય તારીખ આગમન તારીખ પહેલાંની છે', 'The end date is before the start date': 'પૂરું થવાની તારીખ શરૂની તારીખ પહેલાંની છે', 'The last day is before the first day': 'છેલ્લો દિવસ પહેલા દિવસની પહેલાં છે', 'A family can have at most {n} people': 'એક પરિવારમાં વધુમાં વધુ {1} લોકો ઉમેરી શકાય', 'Please enter the guest’s name': 'મહેમાનનું નામ લખો', 'Please choose a room': 'રૂમ પસંદ કરો', '{a} is already {a}': '{1} પહેલેથી {2} છે', 'Only a reservation can be cancelled, and {a} is {a}': 'ફક્ત રિઝર્વેશન રદ થઈ શકે, અને {1} {2} છે',
  '{a} has already paid {n}': '{1} તરફથી {2} પહેલેથી મળ્યા છે', '{a} has nothing to pay': '{1}ને કંઈ ચૂકવવાનું નથી', 'That room doesn’t exist': 'આ રૂમ નથી', 'Room {a} is closed': 'રૂમ {1} બંધ છે', 'Room {a} has {n} free beds for {n} people': 'રૂમ {1}માં {3} લોકો માટે {2} બેડ ખાલી છે', 'Room {a} is full ({n} of {n} beds taken)': 'રૂમ {1} ભરેલો છે ({3}માંથી {2} બેડ ભરેલા)', 'Someone else changed this booking while you had it open. Close it and open it again.': 'તમે ખોલ્યું હતું ત્યારે બીજા કોઈએ આ બુકિંગ બદલ્યું. બંધ કરીને ફરી ખોલો.',
  'Please enter a room number': 'રૂમ નંબર લખો', 'Beds must be a whole number from 1 to 500': 'બેડ 1 થી 500 સુધીની પૂરી સંખ્યા હોવી જોઈએ', 'Please check the floor number': 'માળનો નંબર તપાસો', 'Please describe the problem': 'તકલીફ લખો', 'Please enter a name': 'નામ લખો', 'That email address doesn’t look right': 'ઈમેલ બરાબર લાગતો નથી', 'Please enter a valid email address': 'સાચો ઈમેલ લખો', 'Please enter the event’s name': 'ઇવેન્ટનું નામ લખો', 'Please enter the place': 'સ્થળ લખો', 'Please enter the first and last day': 'પહેલો અને છેલ્લો દિવસ લખો', 'Please choose the events again': 'ઇવેન્ટ ફરી પસંદ કરો',
  'Only an Owner can change where UPI payments go': 'UPI પેમેન્ટ ક્યાં જાય તે ફક્ત ઓનર બદલી શકે', 'That UPI ID doesn’t look right. It’s like name@bank.': 'UPI ID બરાબર લાગતું નથી. તે name@bank જેવું હોય છે.', 'Unknown setting': 'અજાણ્યું સેટિંગ', 'That setting must be a list': 'આ સેટિંગ યાદી હોવું જોઈએ', 'Keep at least one entry in the list': 'યાદીમાં ઓછામાં ઓછું એક રાખો', 'Please enter everyone’s name': 'બધાનાં નામ લખો', 'Please enter your name': 'તમારું નામ લખો', 'Please choose the day you arrive': 'તમે આવવાના તે દિવસ પસંદ કરો', 'Please choose an arrival day before the event ends': 'ઇવેન્ટ પૂરી થાય તે પહેલાંનો આગમન દિવસ પસંદ કરો',
  'There are no rows in that file': 'આ ફાઇલમાં કોઈ લાઇન નથી', 'Please send at most {n} rows at once': 'એક વખતે વધુમાં વધુ {1} લાઇન મોકલો', 'Room {a} is in the file twice': 'રૂમ {1} ફાઇલમાં બે વાર છે', 'There is no room {a}': 'રૂમ {1} નથી', 'Room {a} has no price, so it can’t have a payment': 'રૂમ {1}નો ભાવ નથી, એટલે પેમેન્ટ ન હોઈ શકે', 'Please choose a range of one year or less': 'એક વર્ષ કે ઓછો સમયગાળો પસંદ કરો', 'This room still has guests or reservations': 'આ રૂમમાં હજી મહેમાનો કે રિઝર્વેશન છે', 'A room with that number already exists': 'આ નંબરનો રૂમ પહેલેથી છે', 'That email address already has an account': 'આ ઈમેલનું એકાઉન્ટ પહેલેથી છે',
  'Please choose another event to copy from': 'કૉપી કરવા બીજી ઇવેન્ટ પસંદ કરો', 'Type the event’s name exactly to delete it': 'કાઢી નાખવા ઇવેન્ટનું નામ બરાબર લખો', 'You can’t take the Owner role away from yourself': 'તમે તમારો પોતાનો ઓનર રોલ કાઢી ન શકો', 'Owners have every event. Change their role first.': 'ઓનર પાસે બધી ઇવેન્ટ હોય છે. પહેલાં તેમનો રોલ બદલો.', 'That user isn’t in this event': 'આ યુઝર આ ઇવેન્ટમાં નથી', 'You can’t delete your own account': 'તમે તમારું પોતાનું એકાઉન્ટ કાઢી ન શકો', 'This event isn’t taking requests now': 'આ ઇવેન્ટ હમણાં વિનંતી લેતી નથી', 'We already have your request. Please wait for an answer.': 'તમારી વિનંતી અમને મળી ગઈ છે. જવાબની રાહ જુઓ.', 'Too many requests came in. Please try again in an hour.': 'ઘણી વિનંતીઓ આવી છે. એક કલાક પછી ફરી પ્રયત્ન કરો.', 'This request is already {a}': 'આ વિનંતી પહેલેથી {1} છે',
};
