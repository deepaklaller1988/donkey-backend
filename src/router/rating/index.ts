import { Router } from "express";
import accessControl from "../../middleware/access-control";
import { createRating, getRatings } from "../../controllers/ratings";

const router = Router();
router.use(accessControl)
router.post("/", createRating);
router.get('/', getRatings);



export default router;
