import { Request, Response } from "express";
import { Op } from "sequelize";
import IMDBRating from "../../models/imdb-rating.model";
import moment from "moment";

// Server-only — never NEXT_PUBLIC_*
const apiKey = process.env.MDBLIST_API_KEY;

let mdblistBlockedUntil = 0;
const getBulkRatingsFromMDB = async (
  mediaIds: number[],
  mediaType: string
): Promise<Map<number, number>> => {
  const ratings = new Map<number, number>();

  if (!apiKey || Date.now() < mdblistBlockedUntil) {
    return ratings;
  }

  const mdblistType = mediaType === "movie" ? "movie" : "show";

  try {
    const response = await fetch(
      `https://api.mdblist.com/rating/${mdblistType}/imdb?apikey=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          ids: mediaIds,
          provider: "tmdb",
        }),
      }
    );

    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("Retry-After"));
      const resetAt = Number(response.headers.get("X-RateLimit-Reset"));

      let cooldownMs = 60 * 1000;

      if (retryAfter > 0) {
        cooldownMs = retryAfter * 1000;
      } else if (resetAt > 0) {
        cooldownMs = Math.max(60 * 1000, resetAt * 1000 - Date.now());
      }

      mdblistBlockedUntil = Date.now() + cooldownMs;

      console.log(
        `MDBList rate limit reached. Requests paused for ${Math.ceil(
          cooldownMs / 1000
        )} seconds.`
      );

      return ratings;
    }

    if (!response.ok) {
      console.error("MDBList bulk API error:", response.status);
      return ratings;
    }

    const data = await response.json();

    // MDBList response:
    // { ratings: [{ id: 123, rating: 8.5 }] }
    if (Array.isArray(data?.ratings)) {
      for (const item of data.ratings) {
        const id = Number(item.id);
        const rating = Number(item.rating);

        if (
          Number.isInteger(id) &&
          Number.isFinite(rating) &&
          rating >= 0 &&
          rating <= 10
        ) {
          ratings.set(id, rating);
        }
      }
    }

    return ratings;
  } catch (error) {
    console.error("MDBList bulk rating request failed:", error);
    return ratings;
  }
};

// Bulk IMDb ratings endpoint.
const getBulkCachedRatings = async (req: Request, res: Response) => {
  try {
    const { mediaIds, mediaType } = req.body;

    const normalizedType = String(mediaType || "").trim().toLowerCase();

    if (!["movie", "show", "tv"].includes(normalizedType)) {
      return res.sendError(res, "Invalid media type. Use movie or show.");
    }

    if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
      return res.sendError(res, "Media IDs are required.");
    }

    // Limit each request to 200 IDs.
    if (mediaIds.length > 200) {
      return res.sendError(res, "Maximum 200 media IDs are allowed.");
    }

    const type = normalizedType === "show" ? "tv" : normalizedType;

    const ids = [
      ...new Set(
        mediaIds
          .map((id: any) => Number(id))
          .filter(
            (id: number) => Number.isInteger(id) && id > 0
          )
      ),
    ];

    if (ids.length === 0) {
      return res.sendError(res, "No valid media IDs provided.");
    }

    const cutoffDate = moment().subtract(4, "days").toDate();

    // Get existing database records.
    const cachedRecords = await IMDBRating.findAll({
      where: {
        media_id: {
          [Op.in]: ids,
        },
        media_type: type,
      },
    });

    const cachedMap = new Map<number, any>();

    for (const record of cachedRecords) {
      cachedMap.set(Number(record.get("media_id")), record);
    }

    // Only fetch missing or expired ratings.
    const idsToFetch = ids.filter((id) => {
      const record = cachedMap.get(id);

      if (!record) return true;

      const cachedDate = record.get("cached_date") as Date | null;

      return (
        !cachedDate ||
        new Date(cachedDate).getTime() <= cutoffDate.getTime()
      );
    });

    let fetchedRatings = new Map<number, number>();

    if (idsToFetch.length > 0) {
      fetchedRatings = await getBulkRatingsFromMDB(idsToFetch, type);
    }

    // Save successfully fetched ratings.
    for (const [mediaId, rating] of fetchedRatings.entries()) {
      const existingRecord = cachedMap.get(mediaId);

      if (existingRecord) {
        await existingRecord.update({
          imdb_rating: rating,
          cached_date: new Date(),
        });
      } else {
        const newRecord = await IMDBRating.create({
          media_id: mediaId,
          media_type: type,
          imdb_rating: rating,
          cached_date: new Date(),
        });

        cachedMap.set(mediaId, newRecord);
      }
    }

    // Return fresh ratings and any existing stale ratings.
    const result = ids.map((id) => {
      const record = cachedMap.get(id);

      return {
        media_id: id,
        media_type: type,
        imdb_rating: record
          ? record.get("imdb_rating")
          : null,
      };
    });

    return res.sendSuccess(res, result);
  } catch (error: any) {
    console.error("Bulk cached ratings error:", error);
    return res.sendError(res, error.message);
  }
};

const getCachedRatings = async (req: Request, res: Response) =>{
    const { mediaId, mediaType }: any = req.query;
    try {
        if (!mediaId || !mediaType) {
            console.log("Media Id or Media Type is missing")
            return res.sendError(res, "Media Id or Media Type is missing");
        }

        const findRating = await IMDBRating.findOne({
            where:{
                media_id: mediaId,
                media_type: mediaType
            }
        });

        if(findRating){
            const cachedAt = moment(findRating.cached_date);
            const now = moment();

            // Check if data is still within the 4-day validity period
            if (now.diff(cachedAt, 'days') < 4) {
                console.log('Serving from cache');
                return res.sendSuccess(res, findRating);
            }else{
                const data = await getRatingFromMDBAPI(mediaId, mediaType);
                if (data !== null && data !== undefined) {
                    let update = {
                        imdb_rating : Number(data),
                        cached_date: now
                    }

                    await IMDBRating.update(update, {
                        where: { id: findRating.id }
                    })
                }
                console.log('Refetch Data from MDB after 2 days');
                return res.sendSuccess(res, {
                    ...findRating.dataValues,
                    imdb_rating : data ? data : findRating?.dataValues?.imdb_rating
                })
            }
        }else{
            const data = await getRatingFromMDBAPI(mediaId, mediaType);
            if (data !== null && data !== undefined){
                let update = {
                    media_id: Number(mediaId),
                    media_type: mediaType ? mediaType.toLowerCase() : mediaType,
                    imdb_rating : Number(data),
                    cached_date: Date.now()
                }

                const imdbrating = await IMDBRating.create(update);
                console.log('Cached Rating in server');
                return res.sendSuccess(res, imdbrating);
            }
            console.log('Rating not found');
            return res.sendSuccess(res, {
                imdb_rating : data
            })
        }     
    } catch (error: any) {
        console.log(error)
        return res.sendError(res, error.message);
    }
}

const getRatingFromMDBAPI = async (mediaId: any, mediaType: any) =>{
    try {
        let imdbRating = null;
    // const response = await fetch(`https://mdblist.com/api/?apikey=${apiKey}&tm=${mediaId}&m=${mediaType.toLowerCase() ==='movie' ? 'movie' : 'show'}`);
    const response = await fetch(
    `https://api.mdblist.com/tmdb/${
        mediaType.toLowerCase() === "movie" ? "movie" : "show"
    }/${mediaId}?apikey=${apiKey}`,
    {
        headers: {
        "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Accept": "application/json",
        "Referer": "https://mdblist.com/",
        "Origin": "https://mdblist.com"
        }
    }
    );
     console.log("resposne----------",mediaId, mediaType, response)
     if (!response.ok) {
        console.log("MDB Error:", response.status);
        return null;
    }
    const contentType = response.headers.get("content-type");

    if (!contentType?.includes("application/json")) {
    return null;
    }
    const ratingData = await response.json();
    console.log("ratingData-----",ratingData)
    if(ratingData){
        if(ratingData.ratings && ratingData.ratings.length > 0){
        const imdb = ratingData?.ratings?.find(
            (rating: any) => rating.source === "imdb"
            );

            imdbRating = imdb?.value || null;
        }
      }
      return imdbRating;
    } catch (error) {
        console.error(`Failed to fetch certificate for movie ID ${mediaId}:`, error);
        return null;
    }
}

export { getCachedRatings, getBulkCachedRatings };