// Runs during initial database creation in the official MongoDB image.
db.getSiblingDB("venueverse").createUser({
  user: "vv_catalog",
  pwd: process.env.MONGO_PASSWORD,
  roles: [{ role: "readWrite", db: "venueverse" }],
});
