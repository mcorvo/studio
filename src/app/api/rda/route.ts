
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';

export async function GET() {
  try {
    const rdas = await prisma.rda.findMany({
      orderBy: { id: 'asc' },
    });
    return NextResponse.json(rdas);
  } catch (error) {
    console.error('Failed to fetch RDAs:', error);
    return NextResponse.json({ message: 'Failed to fetch data from database' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!Array.isArray(body)) {
      return NextResponse.json({ message: 'Invalid data format. Expected an array of RDA objects.' }, { status: 400 });
    }
    
    await prisma.$transaction(async (tx) => {
      const allLicenses = await tx.license.findMany({
        select: { Prodotto: true }
      });
      const licenseProductSet = new Set(allLicenses.map(l => l.Prodotto));

      for (const item of body) {
          const anno = parseInt(String(item.anno), 10);
          const licenseExists = licenseProductSet.has(item.prodotto);

          const rdaData: Prisma.RdaCreateInput = {
              rda: String(item.rda ?? ''),
              prodotto: String(item.prodotto ?? ''),
              anno: isNaN(anno) ? new Date().getFullYear() : anno,
              rivenditore: String(item.rivenditore ?? ''),
              license: licenseExists ? { connect: { Prodotto: item.prodotto } } : undefined,
          };

          await tx.rda.upsert({
              where: { id: item.id || -1 },
              update: rdaData,
              create: rdaData,
          });
      }
    });

    return NextResponse.json({ message: 'RDA data saved successfully to database' }, { status: 200 });
  } catch (error) {
    console.error('Failed to save RDA data:', error);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const field = (error.meta?.target as string[])?.[0];
        return NextResponse.json({ message: `Failed to save data. Duplicate value for field: ${field}`}, { status: 409 });
    }
    if (error instanceof SyntaxError) {
        return NextResponse.json({ message: 'Invalid JSON payload provided' }, { status: 400 });
    }
    return NextResponse.json({ message: 'Failed to save data to database. Ensure data matches the RDA model.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
    try {
        const { ids } = await request.json();
        
        if (!Array.isArray(ids) || ids.some(id => typeof id !== 'number')) {
            return NextResponse.json({ message: 'Invalid input. Expected an array of numbers.' }, { status: 400 });
        }
        
        const deleteResponse = await prisma.rda.deleteMany({
            where: {
                id: { in: ids },
            },
        });

        return NextResponse.json({ message: `${deleteResponse.count} record(s) deleted successfully` }, { status: 200 });

    } catch (error) {
        console.error('Failed to delete RDAs:', error);
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
             return NextResponse.json({ message: `Failed to delete records: ${error.message}`}, { status: 409 });
        }
        if (error instanceof SyntaxError) {
            return NextResponse.json({ message: 'Invalid JSON payload provided' }, { status: 400 });
        }
        return NextResponse.json({ message: 'Failed to delete data from database.' }, { status: 500 });
    }
}
