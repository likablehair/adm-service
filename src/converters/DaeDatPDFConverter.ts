import PDFParser from 'pdf2json';
import { DeclarationRawJson } from './PDFConverter';
import { _cells } from './DaeDatCellsMapper';
import {
  columnsInReadingOrder,
  convertArrayToString,
  convertAsterisksToZero,
  parseDecimal,
  splitCityAndCountry,
  toDayMonthYear,
} from 'src/utils/values';
import { validateDaeDat } from 'src/validation/documents';
import { ValidationOptions } from 'src/validation/validator';
import { ValidationIssue } from 'src/validation/errors';
import { documentCodeList } from 'src/utils/documentCodes';

export type DaeDatStatementMapped = {
  consignee: {
    companyName: string;
    companyAddress: string;
    postalCode: string;
    city: string;
    country: string;
  };
  type: string;
  customsExitOffice: string;
  customsExportOffice: string;
  totalPackages: number | undefined;
  totalGrossWeight: number | undefined;
  totalStatisticValue: number;
  acceptanceDate: string;
  releaseDate: string;
  releaseCode: string;
  transitNetworkCountry: string;
  transportMode: number;
  goods: {
    nr: string;
    customsRegime: string;
    requestedRegime: string;
    previousRegime: string;
    statisticValue: number | undefined;
    netWeight: number | undefined;
    ncCode: string;
    description: string;
    identificationCode: string;
    documents: { code: string; identifier: string }[];
  }[];
  validationIssues?: ValidationIssue[];
};

export interface DaeDatJson {
  statement: {
    type: string;
    acceptanceDate: string;
    releaseDate: string;
    customsExitOffice: string;
    customsExportOffice: string;
    totalGrossWeight: string;
    totalPackages: string;
    releaseCode1: string;
    releaseCode2: string;
    transitNetworkCountry: string;
    transportMode: string;
  };
  consignee: {
    companyName1: string;
    companyName2: string;
    companyAddress1: string;
    companyAddress2: string;
    postalCode1: string;
    postalCode2: string;
    cityAndCountry: string;
    city1: string;
    city2: string;
    country1: string;
    country2: string;
  };
  goods: {
    nr1: string;
    nr2: string;
    nr3: string;
    statisticValue1: string;
    statisticValue2: string;
    statisticValue3: string;
    statisticValue4: string;
    statisticValue5: string;
    statisticValue6: string;
    statisticValue7: string;
    statisticValue8: string;
    statisticValue9: string;
    statisticValue10: string;
    statisticValue11: string;
    statisticValue12: string;
    statisticValue13: string;
    statisticValue14: string;
    statisticValue15: string;
    statisticValue16: string;
    statisticValue17: string;
    statisticValue18: string;
    netWeight1: string;
    netWeight2: string;
    netWeight3: string;
    netWeight4: string;
    netWeight5: string;
    netWeight6: string;
    netWeight7: string;
    netWeight8: string;
    netWeight9: string;
    netWeight10: string;
    netWeight11: string;
    netWeight12: string;
    netWeight13: string;
    netWeight14: string;
    netWeight15: string;
    netWeight16: string;
    netWeight17: string;
    netWeight18: string;
    ncCode1: string;
    ncCode2: string;
    ncCode3: string;
    ncCode4: string;
    ncCode5: string;
    ncCode6: string;
    ncCode7: string;
    ncCode8: string;
    ncCode9: string;
    ncCode10: string;
    ncCode11: string;
    ncCode12: string;
    ncCode13: string;
    ncCode14: string;
    ncCode15: string;
    ncCode16: string;
    ncCode17: string;
    ncCode18: string;
    description1: string;
    description2: string;
    description3: string;
    description4: string;
    description5: string;
    description6: string;
    description7: string;
    description8: string;
    requestedRegime1: string;
    requestedRegime2: string;
    requestedRegime3: string;
    requestedRegime4: string;
    requestedRegime5: string;
    requestedRegime6: string;
    requestedRegime7: string;
    requestedRegime8: string;
    requestedRegime9: string;
    requestedRegime10: string;
    requestedRegime11: string;
    requestedRegime12: string;
    requestedRegime13: string;
    requestedRegime14: string;
    requestedRegime15: string;
    requestedRegime16: string;
    requestedRegime17: string;
    requestedRegime18: string;
    previousRegime1: string;
    previousRegime2: string;
    previousRegime3: string;
    previousRegime4: string;
    previousRegime5: string;
    previousRegime6: string;
    previousRegime7: string;
    previousRegime8: string;
    previousRegime9: string;
    previousRegime10: string;
    previousRegime11: string;
    previousRegime12: string;
    previousRegime13: string;
    previousRegime14: string;
    previousRegime15: string;
    previousRegime16: string;
    previousRegime17: string;
    previousRegime18: string;
    dynamicDocuments: string;
    dynamicAddDocs: string;
  }[];
}

const GOOD_DESCRIPTION_COLUMNS = columnsInReadingOrder(
  _cells,
  'goods',
  'description',
);

class DaeDatPDFConverter {
  private getMappedPosition(
    x: number,
    y: number,
  ): { entity?: string; column?: string } {
    const _x = x.toFixed(3);
    const _y = y.toFixed(3);
    const _xy: string = _x.toString() + '-' + _y.toString();

    _cells[Number(_xy)] = { xRange: [x, x], yRange: [y, y] };

    for (const cell in _cells) {
      if (Object.prototype.hasOwnProperty.call(_cells, cell)) {
        const { xRange, yRange, entity, column } = _cells[cell];
        if (
          x >= xRange[0] &&
          x <= xRange[1] &&
          y >= yRange[0] &&
          y <= yRange[1]
        ) {
          return { entity, column };
        }
      }
    }
    return {};
  }
  private map(
    input: DaeDatJson,
    numberOfGoodsPages: number = 0,
    options?: ValidationOptions,
  ): DaeDatStatementMapped {
    const type = input.statement.type?.trim() || '';

    const acceptanceDate = toDayMonthYear(input.statement.acceptanceDate);

    const releaseDate = toDayMonthYear(input.statement.releaseDate);

    const totalPackages = parseDecimal(input.statement.totalPackages);

    const totalGrossWeight = parseDecimal(input.statement.totalGrossWeight);

    const customsExitOffice = input.statement.customsExitOffice?.trim() || '';

    const customsExportOffice =
      input.statement.customsExportOffice?.trim() || '';

    const releaseCode =
      input.statement.releaseCode1?.trim() ||
      input.statement.releaseCode2?.trim() ||
      '';

    const companyName =
      input.consignee.companyName1?.trim() ||
      input.consignee.companyName2?.trim() ||
      '';

    const companyAddress =
      input.consignee.companyAddress1?.trim() ||
      input.consignee.companyAddress2?.trim() ||
      '';

    const postalCode =
      input.consignee.postalCode1?.trim() ||
      input.consignee.postalCode2?.trim() ||
      '';

    const cityAndCountry = input.consignee.cityAndCountry?.trim() || '';

    const consigneeCity =
      input.consignee.city1?.trim() || input.consignee.city2?.trim() || '';

    const consigneeCountry =
      input.consignee.country1?.trim() ||
      input.consignee.country2?.trim() ||
      '';

    const split = splitCityAndCountry(cityAndCountry);

    const city = consigneeCity || split.city;

    const country = consigneeCountry || split.country;

    const transportMode = input.statement.transportMode?.trim() || '-1';

    const transitNetworkCountry =
      input.statement.transitNetworkCountry?.trim() || '';

    const goods = input.goods.map((good) => {
      const statisticValueString =
        good.statisticValue1?.trim() ||
        good.statisticValue2?.trim() ||
        good.statisticValue3?.trim() ||
        good.statisticValue4?.trim() ||
        good.statisticValue5?.trim() ||
        good.statisticValue6?.trim() ||
        good.statisticValue7?.trim() ||
        good.statisticValue8?.trim() ||
        good.statisticValue9?.trim() ||
        good.statisticValue10?.trim() ||
        good.statisticValue11?.trim() ||
        good.statisticValue12?.trim() ||
        good.statisticValue13?.trim() ||
        good.statisticValue14?.trim() ||
        good.statisticValue15?.trim() ||
        good.statisticValue16?.trim() ||
        good.statisticValue17?.trim() ||
        good.statisticValue18?.trim() ||
        '';

      const netWeight =
        good.netWeight18?.trim() ||
        good.netWeight17?.trim() ||
        good.netWeight16?.trim() ||
        good.netWeight15?.trim() ||
        good.netWeight14?.trim() ||
        good.netWeight13?.trim() ||
        good.netWeight12?.trim() ||
        good.netWeight11?.trim() ||
        good.netWeight10?.trim() ||
        good.netWeight9?.trim() ||
        good.netWeight8?.trim() ||
        good.netWeight7?.trim() ||
        good.netWeight6?.trim() ||
        good.netWeight5?.trim() ||
        good.netWeight4?.trim() ||
        good.netWeight3?.trim() ||
        good.netWeight2?.trim() ||
        good.netWeight1?.trim() ||
        '';

      let ncCode =
        good.ncCode1?.trim() ||
        good.ncCode2?.trim() ||
        good.ncCode3?.trim() ||
        good.ncCode4?.trim() ||
        good.ncCode5?.trim() ||
        good.ncCode6?.trim() ||
        good.ncCode7?.trim() ||
        good.ncCode8?.trim() ||
        good.ncCode9?.trim() ||
        good.ncCode10?.trim() ||
        good.ncCode11?.trim() ||
        good.ncCode12?.trim() ||
        good.ncCode13?.trim() ||
        good.ncCode14?.trim() ||
        good.ncCode15?.trim() ||
        good.ncCode16?.trim() ||
        good.ncCode17?.trim() ||
        good.ncCode18?.trim() ||
        '';

      ncCode = ncCode.replace(/[\s/]/g, '').slice(0, 8);

      const identificationCode = ncCode;

      const description = GOOD_DESCRIPTION_COLUMNS.map(
        (column) => (good as unknown as Record<string, string>)[column],
      );

      const requestedRegime =
        good.requestedRegime1?.trim() ||
        good.requestedRegime2?.trim() ||
        good.requestedRegime3?.trim() ||
        good.requestedRegime4?.trim() ||
        good.requestedRegime5?.trim() ||
        good.requestedRegime6?.trim() ||
        good.requestedRegime7?.trim() ||
        good.requestedRegime8?.trim() ||
        good.requestedRegime9?.trim() ||
        good.requestedRegime10?.trim() ||
        good.requestedRegime11?.trim() ||
        good.requestedRegime12?.trim() ||
        good.requestedRegime13?.trim() ||
        good.requestedRegime14?.trim() ||
        good.requestedRegime15?.trim() ||
        good.requestedRegime16?.trim() ||
        good.requestedRegime17?.trim() ||
        good.requestedRegime18?.trim() ||
        '';

      const previousRegime =
        good.previousRegime1?.trim() ||
        good.previousRegime2?.trim() ||
        good.previousRegime3?.trim() ||
        good.previousRegime4?.trim() ||
        good.previousRegime5?.trim() ||
        good.previousRegime6?.trim() ||
        good.previousRegime7?.trim() ||
        good.previousRegime8?.trim() ||
        good.previousRegime9?.trim() ||
        good.previousRegime10?.trim() ||
        good.previousRegime11?.trim() ||
        good.previousRegime12?.trim() ||
        good.previousRegime13?.trim() ||
        good.previousRegime14?.trim() ||
        good.previousRegime15?.trim() ||
        good.previousRegime16?.trim() ||
        good.previousRegime17?.trim() ||
        good.previousRegime18?.trim() ||
        '';

      const customsRegime = `${requestedRegime}${previousRegime}`;

      const statisticValue = parseDecimal(statisticValueString);
      const nr = good.nr1?.trim() || good.nr2?.trim() || good.nr3?.trim() || '';

      const documents = this.convertDocumentsStringToArray(
        good.dynamicDocuments,
      );

      const additionalDocuments = this.convertDocumentsStringToArray(
        good.dynamicAddDocs,
      );

      const formattedDocuments: { code: string; identifier: string }[] = [
        ...documents,
        ...additionalDocuments,
      ].map((doc) => {
        const documentCode = doc.split(/\s*[-–]\s*(.*)/).map((el) => el.trim());

        const code = documentCode[0];
        let identifier = documentCode[1];

        if (identifier) {
          identifier = identifier.replace(/(\s*\/+)$/, '').trim();
        }

        return {
          code,
          identifier: !identifier || identifier === '' ? '-' : identifier,
        };
      });

      return {
        nr,
        documentsSource: [good.dynamicDocuments, good.dynamicAddDocs]
          .filter((cell) => !!cell)
          .join(' '),
        customsRegime,
        requestedRegime,
        previousRegime,
        statisticValue,
        netWeight: parseDecimal(
          convertAsterisksToZero({ netWeight }).netWeight,
        ),
        ncCode,
        identificationCode,
        description: convertArrayToString(description),
        documents: formattedDocuments,
      };
    });

    if (numberOfGoodsPages !== goods.length) {
      throw new Error('Missing mapping for goods');
    }

    if (goods.some((g) => !g.ncCode)) {
      throw new Error('Missing NC Code for goods');
    }

    if (!type || type == '') {
      throw new Error('Missing declaration type');
    }

    if (goods.length === 0) {
      throw new Error('No article was extracted from the declaration');
    }

    const totalStatisticValue =
      Math.round(
        goods.reduce((acc, good) => acc + (good.statisticValue ?? 0), 0) * 100,
      ) / 100;

    const consigneeRaw = {
      companyName,
      companyAddress,
      postalCode,
      city,
      country,
    };

    const validationIssues = validateDaeDat(
      {
        type,
        acceptanceDate,
        releaseDate,
        releaseCode,
        customsExitOffice,
        customsExportOffice,
        totalPackages,
        totalGrossWeight,
        totalStatisticValue,
        transitNetworkCountry,
        transportMode: Number(transportMode),
        consignee: consigneeRaw,
        goods,
      },
      { ...options, layout: 'current' },
    );

    const numberedGoods = goods.map((good, index) => ({
      ...good,
      nr: good.nr?.trim() || String(index + 1),
    }));

    return convertAsterisksToZero({
      type,
      acceptanceDate,
      releaseDate,
      totalPackages,
      totalGrossWeight,
      customsExitOffice,
      customsExportOffice,
      totalStatisticValue,
      releaseCode,
      transitNetworkCountry,
      transportMode: Number(transportMode),
      validationIssues,
      goods: numberedGoods,
      consignee: {
        companyName,
        companyAddress,
        postalCode: postalCode == '*' ? '' : postalCode,
        city: city == '*' ? '' : city,
        country,
      },
    });
  }

  private convertDocumentsStringToArray(
    documentString: string | undefined,
  ): string[] {
    if (!documentString) return [];

    const docCodes = documentCodeList.map((doc) => this.escapeRegExp(doc.code));
    const joinedDocCodes = docCodes.join('|');
    const regex = new RegExp(
      `(${joinedDocCodes})\\s*[-–]\\s*.*?(?=\\s*(?:${joinedDocCodes})\\b|\\s*$)`,
      'g',
    );

    const documentsArray =
      documentString
        .match(regex)
        ?.map((el) => el.trim())
        .filter((el) => !!el && el !== '') || [];

    return documentsArray;
  }

  private escapeRegExp(string: string): string {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  public async run(params: {
    data: { path: string } | { buffer: Buffer };
    validation?: ValidationOptions;
  }): Promise<DaeDatStatementMapped> {
    const pdfParser = new PDFParser();

    const cleanUp = async () => {
      pdfParser.destroy();
    };

    const loadDeclarationFromPDF = new Promise<DeclarationRawJson>(
      (resolve, reject) => {
        /* eslint-disable @typescript-eslint/no-explicit-any */
        pdfParser.on('pdfParser_dataError', (errData: any) => {
          reject(errData.parserError);
        });
        /* eslint-disable @typescript-eslint/no-explicit-any */
        pdfParser.on('pdfParser_dataReady', (pdfData: any) => {
          resolve(pdfData);
        });

        if ('buffer' in params.data) {
          pdfParser.parseBuffer(params.data.buffer);
        } else {
          pdfParser.loadPDF(params.data.path);
        }
      },
    );

    try {
      const declarationRawJson: DeclarationRawJson =
        await loadDeclarationFromPDF;
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const daeDatEntity: any = {
        statement: {},
        consignee: {},
      };

      let pagesNumber: number = 0;
      if (!!declarationRawJson && declarationRawJson.Pages) {
        const pages = declarationRawJson.Pages;
        pagesNumber = pages.length;

        for (let i = 0; i < pages.length; i++) {
          const page = pages[i];
          if (page.Texts) {
            const goodObject: any = {};
            let isTrackingDocs = false;
            let regimeYThreshold = 0;

            for (let j = 0; j < page.Texts.length; j++) {
              const textElement = page.Texts[j];
              const text = decodeURIComponent(textElement.R[0].T);

              // if (i == 0) {
              //   console.log({ x: textElement.x, y: textElement.y, text: text });
              // }

              //console.log({ "page": i + 1, "x": textElement.x, "y": textElement.y, "text": text })

              const mappedPosition: { entity?: string; column?: string } =
                this.getMappedPosition(textElement.x, textElement.y);

              if (mappedPosition.column?.startsWith('previousRegime')) {
                isTrackingDocs = true;
                regimeYThreshold = textElement.y;
              }

              if (text.includes('UNIONE EUROPEA')) {
                isTrackingDocs = false;
              }

              if (isTrackingDocs && textElement.y > regimeYThreshold) {
                const x = textElement.x;

                if (x == 16.125) {
                  const currentDocs = goodObject.dynamicDocuments;
                  goodObject.dynamicDocuments = currentDocs
                    ? `${currentDocs} ${text.trim()}`
                    : text.trim();
                  continue;
                }

                if (x == 1) {
                  const currentAddDocs = goodObject.dynamicAddDocs;
                  goodObject.dynamicAddDocs = currentAddDocs
                    ? `${currentAddDocs} ${text.trim()}`
                    : text.trim();
                  continue;
                }
              }

              if (!mappedPosition.column || !text.trim()) {
                continue;
              } else if (!!mappedPosition.entity && !!mappedPosition.column) {
                if (i > 0) {
                  if (!daeDatEntity[mappedPosition.entity])
                    daeDatEntity[mappedPosition.entity] = [];

                  if (Array.isArray(daeDatEntity[mappedPosition.entity])) {
                    goodObject[mappedPosition.column] = text.trim();

                    const lastItem =
                      daeDatEntity[mappedPosition.entity].slice(-1)[0];

                    const isNewItem =
                      !lastItem ||
                      (!!lastItem.nr1 &&
                        lastItem.nr1 !== goodObject.nr1 &&
                        lastItem.nr1 !== goodObject.nr2 &&
                        lastItem.nr1 !== goodObject.nr3) ||
                      (!!lastItem.nr2 &&
                        lastItem.nr2 !== goodObject.nr1 &&
                        lastItem.nr2 !== goodObject.nr2 &&
                        lastItem.nr2 !== goodObject.nr3) ||
                      (!!lastItem.nr3 &&
                        lastItem.nr3 !== goodObject.nr1 &&
                        lastItem.nr3 !== goodObject.nr2 &&
                        lastItem.nr3 !== goodObject.nr3);

                    if (isNewItem)
                      daeDatEntity[mappedPosition.entity].push(goodObject);
                  }
                } else {
                  if (!daeDatEntity[mappedPosition.entity])
                    daeDatEntity[mappedPosition.entity] = {};

                  daeDatEntity[mappedPosition.entity][mappedPosition.column] =
                    text.trim();
                }
              }
            }
          }
        }
      } else {
        throw new Error('No Pages found in the PDF.');
      }

      const accountingStatementMapped = this.map(
        daeDatEntity,
        pagesNumber - 1,
        params.validation,
      );

      await cleanUp();
      return accountingStatementMapped;
    } catch (error) {
      await cleanUp();
      throw new Error('parsing PDF DAE/DAT:' + error); // Returning an empty object
    }
  }
}
export default DaeDatPDFConverter;
