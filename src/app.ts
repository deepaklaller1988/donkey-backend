import dotenv from "dotenv";
// dotenv.config({ path: `.env.${process.env.NODE_ENV || "development"}` });
// dotenv.config();

dotenv.config({ path: `.env.${process.env.NODE_ENV || "local"}` });
dotenv.config();

import sequelize from "./util/dbConn";
import { createApp } from "./create-app";

console.log(process.env.NODE_ENV);

const app = createApp();

const connectToDb = async () => {
  await sequelize.sync({ force: false });
  try {
    await sequelize.authenticate();
    console.log("Database Connected successfully.");
  } catch (error) {
    console.error("Unable to connect to the database:", error);
  }
};

if (require.main === module) {
  app.listen(5000, () => {
    void connectToDb();
    console.log(`[*] Server listening on Port ${5000}`);
  });
}

export default app;
