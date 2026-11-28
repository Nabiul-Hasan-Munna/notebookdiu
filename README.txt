UNIVERSEDIU + ORIGINAL CHATHIVE PERSONAL CHAT INTEGRATION

Package contents:
- src/pages/MessagesPage.tsx
- src/pages/messages-chathive.css
- public/chathive/personal-chat-template.html
- public/chathive/assets/ (original Chathive template assets)

IMPORTANT
- The existing UniverseDIU API/backend is retained. Do not replace api.ts or server files.
- The React page continues using the existing messaging API calls and authentication token.
- The HTML is the original Chathive Personal Chat layout, with only the sample-data regions replaced by React mount slots and dead demo-page links disabled.

INSTALL (PowerShell, from your project root)
1) Make a Git backup first:
   git add -A
   git commit -m "Backup before Chathive messages integration"

2) Extract this ZIP directly into your project root (the ZIP already contains src/ and public/ at its root). Allow Windows to merge folders and replace the existing MessagesPage.tsx and messages-chathive.css when prompted.

3) Do NOT replace src/services/api.ts, server/, database files, AuthContext, or route configuration.

4) Run:
   npm run build

5) Start the app and open the Messages page. The template is fetched from:
   /chathive/personal-chat-template.html

Notes:
- Groups, voice/video calls, reactions, templates and other demo-only actions are not backed by the current direct-message API. They remain nonfunctional/marked as unavailable rather than showing fake sample conversations.
- The package preserves current direct-message behavior: conversation loading, student search, sending, attachments, replies, deletion, typing status and profile details.
