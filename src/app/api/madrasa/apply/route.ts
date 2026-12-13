import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Madrasa from '@/lib/models/Madrasa';
import { getBdMobileValidationError } from '@/lib/phoneValidation';

export async function POST(req: Request) {
  try {
    await connectToDatabase();
    const data = await req.json();

    const phone1Err = getBdMobileValidationError(data.phone1);
    if (phone1Err) {
      return NextResponse.json({ success: false, error: phone1Err }, { status: 400 });
    }
    if (data.phone2 && String(data.phone2).trim()) {
      const phone2Err = getBdMobileValidationError(data.phone2);
      if (phone2Err) {
        return NextResponse.json({ success: false, error: `ফোন নম্বর-২: ${phone2Err}` }, { status: 400 });
      }
    }
    
    // Generate an 8-digit tracking ID
    const trackingId = Math.floor(10000000 + Math.random() * 90000000).toString();

    const application = new Madrasa({
      ...data,
      trackingId,
      status: 'PENDING'
    });

    await application.save();

    return NextResponse.json({ success: true, trackingId }, { status: 201 });
  } catch (error: any) {
    console.error('Failed to submit application:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
