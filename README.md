MILITARY EQUIPMENT & MAINTENANCE MANAGEMENT SYSTEM (MEMs)
=========================================================

WHAT IS IN THIS FOLDER
  backend/     the server (Node.js + Express) that talks to MySQL and serves
               the pages. The API lives here.
  frontend/    the pages you see in the browser (HTML, CSS, JavaScript).
  database/    memms.sql - the whole database: all 8 tables plus demo data.
  README.txt   this file.
  DEPLOY.txt   how to put the app online so it runs without your PC and
               without starting the backend every time (a normal link).
  .gitignore   keeps node_modules and .env out of GitHub.

WHAT YOU NEED INSTALLED
  1. Node.js 22 or newer ......... https://nodejs.org
  2. MySQL Server 8 (or MariaDB 10.6+) ... https://dev.mysql.com/downloads/
     MySQL Workbench ............. https://dev.mysql.com/downloads/workbench/
     (Workbench is optional - but it is what you use to watch the data.)

WANT IT ONLINE INSTEAD OF localhost?
  Follow DEPLOY.txt. Same code - the server reads the cloud database
  settings from the host automatically, and the demo data is created on
  the first start. You get a normal web address, nothing to run on your PC.

HOW TO RUN IT (on your own PC)
  1. Install Node.js and MySQL Server. During the MySQL setup you choose a
     root password. Remember it, you need it in step 3.

  2. Start MySQL Server, then open a terminal in the "backend" folder and
     install the packages:

         cd backend
         npm install

  3. Make a copy of ".env.example" named ".env" (same folder) and fill in
     your MySQL password:

         DB_HOST=localhost
         DB_PORT=3306
         DB_USER=root
         DB_PASSWORD=your_mysql_password
         DB_NAME=memms
         PORT=3000

  4. Start the server (still inside "backend"):

         npm start

     You should see:  MEMs running on http://0.0.0.0:3000

  5. Open http://localhost:3000 in your browser.

  Stop the server with Ctrl+C. Start it again with "npm start".

  The first time it runs, the server creates the database "memms", all the
  tables and the demo rows by itself. So you do not have to run any SQL to
  get started - but you can (see the next part).

LOADING THE DATABASE FILE IN MYSQL WORKBENCH
  database/memms.sql contains the exact same tables and demo data, in case
  you want the database there before you start the app, or you want to reset
  it to the original data:

  1. Open MySQL Workbench and double-click your local connection.
  2. File > Open SQL Script... > pick database/memms.sql.
  3. Click the lightning bolt (Execute) to run the whole file.
  4. In the left "SCHEMAS" panel, right-click and choose "Refresh All".
     The "memms" schema and its 8 tables appear.
  5. Right-click a table > "Select Rows - Limit 1000" to look inside it.

  Note: this script drops and recreates the tables, so it clears whatever
  was in them. Only run it if you want to go back to the starting data.

SEEING YOUR CHANGES WHILE THE APP IS RUNNING
  The app and Workbench talk to the SAME database ("memms" on your local
  MySQL server). So anything you add, edit or delete in the app is written
  to the same tables you are looking at in Workbench.

  Workbench does not update the grid by itself. To see fresh rows:

    - click the refresh icon at the top right of the result grid, or
    - press Ctrl+R with the grid selected, or
    - run the query again, for example:

          SELECT * FROM equipment ORDER BY equipment_id;
          SELECT * FROM maintenance_records ORDER BY date DESC;

  So the quick way to prove it: add an equipment record in the browser,
  then run the SELECT above in Workbench and the new row is there.

  To watch it more comfortably, keep the query tab open and press Ctrl+R
  after each change in the app.

TABLES IN THE DATABASE
  units                military units (UNIT-01, ...)
  personnel            soldiers, each in a unit
  equipment            the hardware, each assigned to a unit
  technicians          the people who do the maintenance
  allocations          which soldier has which equipment, issue/return dates
  maintenance_records  every maintenance job, cost, status, notes
  spare_parts          parts stock with quantity and unit cost
  maintenance_parts    which parts were used on which maintenance job

  A few rules the backend enforces, so the data stays sensible:
    - IDs like EQ-2001 must be unique.
    - Required fields are checked before saving.
    - A return date cannot be earlier than the issue date.
    - Equipment that is still allocated out cannot be decommissioned.
    - A record still used by another table cannot be deleted.

IF SOMETHING GOES WRONG
  "Could not connect to MySQL"
      MySQL Server is not running, or the password in backend/.env is wrong.
      Start MySQL (Services on Windows, or "sudo service mysql start" on
      Linux / "brew services start mysql" on macOS) and check .env.

  "Port 3000 already in use"
      An older copy is still running. Close that terminal, or change PORT in
      backend/.env to 3001 and open http://localhost:3001.

  The page loads but shows "Could not load..."
      The server is running but the database query failed. Check the terminal
      window where you ran "npm start" - the reason is printed there.
