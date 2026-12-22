import * as soap from 'soap';
import https from 'https';
import fetch from 'node-fetch';
import * as fs from 'node:fs';
import { resolve } from 'path';
import { parseStringPromise } from 'xml2js';
import EncryptionManager from 'src/managers/encryption.manager';
import ArubaSignatureManager from 'src/managers/arubaSignature.manager';

export type BaseProcessRequest<T> = {
  data: {
    xml: T;
    dichiarante: string;
  };
  security: {
    admCertificate: {
      path?: string;
      file?: Buffer;
      passphrase: string;
    };
    identity: {
      otpPWD: string;
      typeOtpAuth: string;
      user: string;
      userPWD?: string;
      delegatedUser?: string;
      delegatedPassword?: string;
      delegatedDomain?: string;
    };
  };
  serviceId: string;
};

export type ProcessResponseFromXML = {
  'soapenv:Envelope': {
    'soapenv:Body': {
      'ns2:Output': {
        'ns2:IUT': string;
        'ns2:esito': {
          'ns2:codice': string;
          'ns2:messaggio': string;
        };
        'ns2:data'?: string;
        'ns2:dataRegistrazione': string;
      };
    };
  };
};

export type ProcessResponse = {
  IUT: string | null;
  esito: Esito | null;
  data?: string | null; //base64 encoded string
  dataRegistrazione: string | null; //Date in string format,
  xml: string | null;
};

export type Esito = {
  codice: string | null;
  messaggio: string | null;
};

export type ProcessRequest<T> = Omit<BaseProcessRequest<T>, 'serviceId'>;

type HTTPRequestType = {
  xmlParams: {
    serviceId: string;
    data: {
      xml: string;
      dichiarante: string;
    };
  };
  security: {
    admCertificate: {
      file: Buffer;
      passphrase: string;
    };
  };
};

export default abstract class BaseRequest<T> {
  private _httpsUrl: string;
  private _httpSoapAction: string;
  private _soapUrl: string;
  private _encryption;
  private _successCodes: string[];
  private _errorCodes: string[];

  constructor(
    httpsUrl: string,
    soapUrl: string,
    httpSoapAction: string,
    successCodes: string[],
    errorCodes: string[],
  ) {
    this._httpsUrl = httpsUrl;
    this._soapUrl = soapUrl;
    this._httpSoapAction = httpSoapAction;
    this._encryption = new EncryptionManager();
    this._successCodes = successCodes;
    this._errorCodes = errorCodes;
  }

  abstract processRequest(params: ProcessRequest<T>): Promise<{
    type: 'success' | 'error' | 'unknown';
    message: ProcessResponse | undefined;
  }>;

  protected abstract createSoapEnvelope(
    params: Omit<BaseProcessRequest<string>, 'security'>,
  ): string;

  protected abstract createXMLForRequest(params: T): string;

  protected async asyncBaseProcessRequest(
    params: BaseProcessRequest<string>,
  ): Promise<{
    type: 'success' | 'error' | 'unknown';
    message: ProcessResponse;
  }> {
    try {
      const arubaSign = new ArubaSignatureManager();

      const binaryXML = Buffer.from(params.data.xml).toString('base64');
      const signedCodedXML = await arubaSign.xmlSignature({
        inputType: 'BYNARYNET',
        binaryInput: binaryXML,
        xmlSignatureType: 'XMLENVELOPED',
        identity: params.security.identity,
        signatureProfile: 'ETSI_TS_103171_v2_1_1',
      });

      if (!signedCodedXML) {
        throw new Error('signXML');
      }

      const xmlParams = {
        serviceId: params.serviceId,
        data: {
          xml: signedCodedXML,
          dichiarante: params.data.dichiarante,
        },
      };

      let certificateBuffer: Buffer;
      if (params.security.admCertificate.path) {
        certificateBuffer = fs.readFileSync(
          params.security.admCertificate.path,
        );
      } else if (params.security.admCertificate.file) {
        certificateBuffer = params.security.admCertificate.file;
      } else {
        throw new Error('Certificate not found');
      }

      const admCertificatePassphrase =
        params.security.admCertificate.passphrase;

      const newAdmCertificate = await this._encryption.convertPKCS12Encryption({
        certFile: certificateBuffer,
        passphrase: admCertificatePassphrase,
      });

      return await this._fetchRequest({
        xmlParams,
        security: {
          admCertificate: {
            file: newAdmCertificate,
            passphrase: admCertificatePassphrase,
          },
        },
      });
    } catch (error: unknown) {
      let localError: Error;

      if (error instanceof Error) {
        localError = error;
      } else if (typeof error === 'string') {
        localError = new Error(error);
      } else {
        localError = new Error('Unknown error');
      }

      throw localError;
    }
  }

  //DEPRECATED
  private async _soapRequest(params: HTTPRequestType) {
    try {
      const localUrl = import.meta.env.DEV
        ? resolve('public', this._soapUrl)
        : resolve(__dirname, this._soapUrl);

      const client = await soap.createClientAsync(localUrl);
      client.setSecurity(
        new soap.ClientSSLSecurityPFX(
          params.security.admCertificate.file,
          params.security.admCertificate.passphrase,
        ),
      );

      const resultProcess = await client.processAsync(params.xmlParams);

      const message: ProcessResponse = {
        ...resultProcess[0],
        xml: resultProcess[1],
      };

      return {
        type: 'success',
        message: message,
      };
    } catch (err: unknown) {
      if (err instanceof Error) {
        console.log('_soapRequest', err.stack);
        throw new Error(err.message);
      } else {
        throw new Error('Unknown error');
      }
    }
  }

  private async _fetchRequest(params: HTTPRequestType): Promise<{
    type: 'success' | 'error' | 'unknown';
    message: ProcessResponse;
  }> {
    try {
      const soapEnvelope = this.createSoapEnvelope(params.xmlParams);

      const configuredHttpsAgent = new https.Agent({
        pfx: params.security.admCertificate.file,
        passphrase: params.security.admCertificate.passphrase,
        host: 'interop.adm.gov.it',
        keepAlive: false,
      });

      const response = await fetch(this._httpsUrl, {
        method: 'POST',

        headers: {
          'Content-Type': 'text/xml;charset=UTF-8',
          SOAPAction: this._httpSoapAction,
        },
        body: soapEnvelope,
        agent: configuredHttpsAgent,
      });

      const xmlResponse = await response.text();

      const output = await readAdmOutput(xmlResponse, response.status);

      const IUT = output['ns2:IUT'];
      const dataRegistrazione = output['ns2:dataRegistrazione'];
      const data = output['ns2:data'];
      const esito = {
        codice: output['ns2:esito']['ns2:codice'],
        messaggio: output['ns2:esito']['ns2:messaggio'],
      };
      const xml = xmlResponse;

      const responseObject: ProcessResponse = {
        IUT,
        data,
        dataRegistrazione,
        esito,
        xml,
      };

      if (this._successCodes.includes(esito.codice)) {
        return {
          type: 'success',
          message: responseObject,
        };
      } else if (this._errorCodes.includes(esito.codice)) {
        return {
          type: 'error',
          message: responseObject,
        };
      } else {
        return {
          type: 'unknown',
          message: responseObject,
        };
      }
    } catch (error: unknown) {
      let localError: Error;

      if (error instanceof Error) {
        localError = error;
      } else if (typeof error === 'string') {
        localError = new Error(error);
      } else {
        localError = new Error('Unknown error');
      }

      throw localError;
    }
  }
}

type AdmOutput =
  ProcessResponseFromXML['soapenv:Envelope']['soapenv:Body']['ns2:Output'];

async function readAdmOutput(
  xmlResponse: string,
  httpStatus: number,
): Promise<AdmOutput> {
  let parsed: ProcessResponseFromXML | undefined;
  try {
    parsed = await parseStringPromise(xmlResponse, { explicitArray: false });
  } catch {
    parsed = undefined;
  }

  const output = parsed?.['soapenv:Envelope']?.['soapenv:Body']?.['ns2:Output'];
  if (!output) {
    throw new Error(
      `ADM replied without the expected Output (HTTP ${httpStatus}): ${readableText(xmlResponse)}`,
    );
  }
  return output;
}

function readableText(reply: string): string {
  const text = reply
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 200 ? `${text.slice(0, 200)}…` : text;
}
