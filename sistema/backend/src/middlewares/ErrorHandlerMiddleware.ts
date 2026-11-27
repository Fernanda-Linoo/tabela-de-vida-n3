import { NextFunction, Request, Response } from 'express';
import { ApiException } from '../models/DomainModels';

/** Tratamento centralizado de erros: JSON padronizado com status, erro e timestamp (RN024 / RNF010). */
export class ErrorHandlerMiddleware {
  static notFoundHandler = (req: Request, _res: Response, next: NextFunction) => {
    next(ApiException.notFound(`Rota não encontrada: ${req.method} ${req.originalUrl}`));
  };

  static handle = (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    let status = 500;
    let message = 'Erro interno do servidor.';
    let details: unknown;
    if (err instanceof ApiException) {
      status = err.statusCode;
      message = err.message;
      details = err.details;
    } else if (err instanceof SyntaxError && 'body' in (err as object)) {
      status = 400;
      message = 'JSON inválido no corpo da requisição.';
    } else if (err && typeof err === 'object' && 'code' in err && typeof (err as any).code === 'string') {
      const code = (err as any).code as string;
      if (code === '23503' || code === '23505' || code === '23514' || code === '22P02') {
        status = 400;
        message = `Violação de integridade no banco de dados (${code}).`;
        details = (err as any).detail;
      }
    }
    if (status >= 500) console.error('[ERRO]', err);
    res.status(status).json({ status, erro: message, detalhes: details, caminho: req.originalUrl, timestamp: new Date().toISOString() });
  };
}
