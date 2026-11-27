import { getCachedRatings, getBulkCachedRatings } from "../../controllers/cached-ratings";
import { Router } from "express";

const router = Router();
// Public catalog metadata cache (no user data). MDBList key is server-side only.
router.get("/imdb-rating", getCachedRatings);
router.post("/imdb-rating/bulk", getBulkCachedRatings);
 
export default router;
