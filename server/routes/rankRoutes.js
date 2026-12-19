import express from "express";
import auth from "../middleware/auth";
import { addKeyword, deleteKeyword, getKeyword, getKeywords, refreshKeyword, toggleTracking } from "../controllers/rankController";


const rankRouter = express.Router();

rankRouter.post('/add',auth,addKeyword);
rankRouter.get('/list',auth,getKeywords);
rankRouter.get('/:id',auth,getKeyword);
rankRouter.get('/:id/refresh',auth,refreshKeyword);
rankRouter.get('/:id/toggle',auth,toggleTracking);
rankRouter.get('/:id',auth,deleteKeyword);

export default rankRouter;