# Meridian Estates

A small real estate website with an admin panel.

## Run

Needs Node 22.13 or newer.

```
npm install
npm start
```

- Website: http://localhost:8765
- Admin panel: http://localhost:8765/admin (create the admin account on first visit)

## Database

The server uses MySQL first. `mysql.json` is created on the first run; change it if your MySQL user or password is different:

```json
{
  "host": "127.0.0.1",
  "port": 3306,
  "user": "root",
  "password": "",
  "database": "meridian"
}
```

The database and tables are created automatically, and `db.json` fills them the first time.
If MySQL does not connect, the server uses SQLite (`data.sqlite`).

`mysql.json`, `data.sqlite` and `uploads/` are not pushed to GitHub.

## Team

- Proyas: public website
- Mithila: admin panel and login
- Anupam: database, uploads and finishing
