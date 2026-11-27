import accessControl from "../../middleware/access-control";
import {
  createUser,
  forgotPassword,
  getUserPrefs,
  loginUser,
  myDetails,
  resetPassword,
  updateUserDetails,
  updateUserPrefs,
} from "../../controllers/users/index";
import { Router } from "express";

const router = Router();

// Public auth endpoints
router.post("/signup", createUser);
router.post("/login", loginUser);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

// GET /get-users removed: was unauthenticated and returned emails + password hashes.
// No frontend consumer. Do not re-expose a bulk user dump without admin RBAC.

// Authenticated user endpoints
router.use(accessControl);
router.get("/my-details", myDetails);
router.post("/update-userdetail", updateUserDetails);
router.get("/prefs", getUserPrefs);
router.put("/prefs", updateUserPrefs);

export default router;
