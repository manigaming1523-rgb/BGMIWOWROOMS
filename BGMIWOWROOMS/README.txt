BGMI ESPORTS HUB

FILES
index.html, style.css, script.js = the website. firestore.rules = database security.

1. FIREBASE (console.firebase.google.com, project bgmi-rooms-30994)
   a. Authentication > Sign-in method > enable Email/Password.
   b. Authentication > Users: your admin user's UID must be nqtU3fDFa6e0VhUJ16XBy2Zbw223.
      A newly created user gets a different UID. If yours differs, change it in
      BOTH script.js and firestore.rules.
   c. Authentication > Settings > Authorized domains: make sure "localhost" is listed,
      and add 127.0.0.1 if it is missing.
   d. Firestore Database: create the database if you have none (production mode).
   e. Firestore Database > Rules: paste all of firestore.rules, then press Publish.
      The playerResults collection appears by itself when you save the first result.

2. RUN WITH VS CODE
   a. Extract the ZIP. In VS Code: File > Open Folder > bgmi-esports-hub.
   b. Extensions (Ctrl+Shift+X): install "Live Server" by Ritwick Dey.
   c. Right-click index.html > Open with Live Server.
   Do not double-click index.html: the scripts need a web server.

3. TEST (with your real Firebase)
   [ ] Page shows "No results published yet."
   [ ] A wrong password shows an error.
   [ ] Admin login opens the dashboard and survives a page refresh.
   [ ] Add, edit and delete a result. The top table changes without reloading.
   [ ] Rename and delete a match.
   [ ] Match filter and match history cards show the right players.
   [ ] A private window shows results but no dashboard.
   [ ] Log out hides the dashboard.
   [ ] Press F12 > Console: no red errors.
