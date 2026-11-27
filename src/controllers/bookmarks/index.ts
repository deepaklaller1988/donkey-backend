import { Request, Response } from "express";
import BookMarks from "../../models/bookmark.model";
import { getAuthUserId } from "../../util/auth-user";

const mediaIdStr = (mediaId: any) =>
  typeof mediaId === "string" ? mediaId : mediaId.toString();

const createBookmark = async (req: Request, res: Response) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.sendError(res, "Unauthorized");
    }

    const isExist = await BookMarks.findOne({
      where: {
        user_id: userId,
        media_id: mediaIdStr(req.body.mediaId),
        media_type: req.body.mediaType,
      },
    });

    if (isExist) {
      return res.sendError(res, "It's already exist in bookmarks.");
    }

    const bookmark = await BookMarks.create({
      user_id: userId,
      media_id: req.body.mediaId,
      media_type: req.body.mediaType,
      bookmark_type: req.body.bookmarkType,
      imdb_id: req.body.imdbId,
    });
    return res.sendSuccess(res, bookmark);
  } catch (error: any) {
    console.log(error);
    return res.sendError(res, error.message);
  }
};

const getBookmarks = async (req: Request, res: Response) => {
  const searchTerm = req.query.search || "";
  const bookmarkType = req.query.bookmarkType || "";
  const sortOrder = req.query.sort || "desc";
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const offset = (page - 1) * limit;
  const whereCondition: any = {};
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.sendError(res, "Unauthorized");
    }

    // Ignore client-supplied userId — only the authenticated owner may read.
    if (bookmarkType) {
      whereCondition.bookmark_type = bookmarkType;
    }

    if (req.query.pagination === "true") {
      const { count, rows } = await BookMarks.findAndCountAll({
        where: {
          ...whereCondition,
          user_id: userId,
        },
        order: [["id", sortOrder as any]],
        offset,
        limit,
      });
      return res.sendPaginationSuccess(res, rows, count);
    }

    const bookMarks = await BookMarks.findAll({
      where: {
        ...whereCondition,
        user_id: userId,
      },
      order: [["id", sortOrder as any]],
    });
    return res.sendSuccess(res, bookMarks);
  } catch (error: any) {
    console.log(error);
    return res.sendError(res, error.message);
  }
};

const updateBookmark = async (req: Request, res: Response) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.sendError(res, "Unauthorized");
    }

    const bookmark = await BookMarks.update(
      { bookmark_type: req.body.bookmarkType },
      {
        where: {
          user_id: userId,
          media_id: mediaIdStr(req.body.mediaId),
          media_type: req.body.mediaType,
        },
      }
    );
    return res.sendSuccess(res, bookmark);
  } catch (error: any) {
    console.log(error);
    return res.sendError(res, error.message);
  }
};

const deleteBookmark = async (req: Request, res: Response) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.sendError(res, "Unauthorized");
    }

    const bookmark = await BookMarks.destroy({
      where: {
        user_id: userId,
        media_id: mediaIdStr(req.body.mediaId),
        media_type: req.body.mediaType,
      },
    });
    return res.sendSuccess(res, bookmark);
  } catch (error: any) {
    console.log(error);
    return res.sendError(res, error.message);
  }
};

export { createBookmark, getBookmarks, updateBookmark, deleteBookmark };
