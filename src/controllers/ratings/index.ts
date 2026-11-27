import { Request, Response } from "express";
import { Op, Sequelize } from "sequelize";
import Ratings from "../../models/ratings.model";
import { getAuthUserId } from "../../util/auth-user";

const createRating = async (req: Request, res: Response) => {
  const { value, movieId, ip, mediaType } = req.body;
  const userId = getAuthUserId(req);

  if (!userId) {
    return res.sendError(res, "Unauthorized");
  }

  if (value < 0 || value > 5) {
    return res.sendError(res, "Invalid rating value. Must be between 1 and 5.");
  }

  try {
    const existingRating = await Ratings.findOne({
      where: {
        userId,
        movieId,
        mediaType,
      },
    });

    if (existingRating) {
      return res.sendError(res, "You have already rated this movie");
    }

    const newRating = await Ratings.create({
      movieId,
      value,
      ipAddress: ip,
      userId,
      mediaType,
    });

    return res.sendSuccess(res, newRating);
  } catch (error: any) {
    console.error("Error saving rating:", error);
    return res.sendError(res, error.message);
  }
};

const getRatings = async (req: Request, res: Response) => {
  const { movieId, id, ip, mediaType } = req.query;

  try {
    let whereCondition: any = {};

    if (movieId) {
      whereCondition.movieId = movieId;
    }
    if (mediaType) {
      whereCondition.mediaType = mediaType;
    }
    if (ip) {
      whereCondition.ipAddress = {
        [Op.like]: "%" + ip + "%",
      };
    } else if (id !== undefined && id !== "null") {
      // Prefer authenticated subject when present; never trust arbitrary user dumps
      const authId = getAuthUserId(req);
      whereCondition.userId = authId ? authId : String(id);
    }

    const rating = await Ratings.findOne({
      where: whereCondition,
    });

    if (!rating) {
      return res.sendSuccess(res, { rating: 0 });
    }

    const ratingCount = await Ratings.findOne({
      where: whereCondition,
      attributes: [
        [Sequelize.literal('AVG(CAST("value" AS NUMERIC)) * 2'), "rating"],
        [
          Sequelize.fn("COUNT", Sequelize.fn("DISTINCT", Sequelize.col("id"))),
          "total",
        ],
      ],
    });

    return res.sendSuccess(res, { rating, ratingCount });
  } catch (error: any) {
    console.error("Error retrieving rating:", error);
    return res.sendError(res, error.message);
  }
};

export { createRating, getRatings };
