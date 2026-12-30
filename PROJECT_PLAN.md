# Meridian Estates: project plan

A small real estate website made by 3 members.

## Tech
- HTML, Tailwind (CDN), JavaScript
- Node.js server, no Express (Node 22.13 or newer)
- MySQL database, SQLite if MySQL does not connect
- Public website + admin panel with email and password login
- Colors: cream background, dark text, gold and dark teal
- Runs on http://localhost:8765

## Files
| File | What it does | Who |
|---|---|---|
| index.html, app.js | home page | Proyas |
| property.html, property.js | property details page | Proyas |
| server.js | server and API | Proyas, then Member 2 and 3 |
| db.json | sample data | Proyas |
| admin.html, admin.js | admin panel | Member 2 |
| database.js, mysql.json | database | Member 3 |
| cursor.js | mouse animation | Member 3 |
| README.md | how to run | Member 3 |

## Data
agents, properties (with images and video), categories, contact messages,
settings (home title and text), slider images, admin account.

## API
| API | Use | Who |
|---|---|---|
| GET /api/data | all public data | Proyas |
| POST /api/messages | contact form | Proyas |
| /api/me, /api/setup, /api/login, /api/logout, /api/password | login | Member 2 |
| /api/properties, /api/categories, /api/agents, /api/slides, /api/settings, /api/messages | manage from admin | Member 2 |
| POST /api/upload | image and video upload | Member 3 |

## Checklist
### Proyas: public website
- [x] Home page: slider, search and filter, property cards, agents, mortgage calculator, contact form
- [x] Property details page: images, video, info, agent, message form
- [x] server.js and db.json with 5 sample properties
- [x] Animation and phone layout

### Member 2: admin panel
- [ ] Admin panel at /admin with sidebar
- [ ] Login, logout, change password (password saved as hash)
- [ ] Add, edit, delete properties with many images and a video link
- [ ] Categories, agents, slider, home text, contact messages
- [ ] Nothing changes without login

### Member 3: database and finishing
- [ ] MySQL with SQLite fallback, tables created automatically
- [ ] Image (5 MB) and video (50 MB) upload, "Add images" on the property page
- [ ] Mouse animation
- [ ] Final testing and README
