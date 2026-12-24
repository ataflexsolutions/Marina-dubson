'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { amountDue, cardFee } from '@/lib/billing'
import { Printer, Download, ArrowLeft, CreditCard, Check } from 'lucide-react'

export default function InvoiceDetailPage() {
    const params = useParams()
    const router = useRouter()
    const [invoice, setInvoice] = useState<any>(null)
    const [loading, setLoading] = useState(true)
    const [payByCard, setPayByCard] = useState(false)
    const [paying, setPaying] = useState(false)
    const [notice, setNotice] = useState('')

    useEffect(() => {
        const fetchInvoice = async () => {
            try {
                const token = localStorage.getItem('token')
                const res = await fetch(`/api/invoices/${params.id}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                })
                if (res.ok) {
                    const data = await res.json()
                    setInvoice(data)
                    return data.status as string
                }
            } catch (error) {
                console.error('Failed to fetch invoice:', error)
            } finally {
                setLoading(false)
            }
        }

        let timer: ReturnType<typeof setTimeout>
        const load = async (attempt: number) => {
            const status = await fetchInvoice()
            if (!new URLSearchParams(window.location.search).has('paid')) return
            // Back from Stripe: its confirmation usually arrives within seconds
            if (status === 'PAID') {
                setNotice('Payment received. Thank you!')
            } else if (attempt < 10) {
                setNotice('Payment submitted. Waiting for confirmation...')
                timer = setTimeout(() => load(attempt + 1), 3000)
            } else {
                setNotice('Your payment was submitted. This bill will show as paid once it is confirmed; please do not pay again.')
            }
        }
        load(0)
        return () => clearTimeout(timer)
    }, [params.id])

    const handleSettle = async () => {
        if (!invoice.cardPayments) {
            // Card payments are off for now: one click settles the bill
            if (!confirm(`Pay $${amountDue(invoice).toFixed(2)} for bill ${invoice.invoiceNumber}?`)) return
            setPaying(true)
            setNotice('')
            try {
                const res = await fetch(`/api/invoices/${params.id}/pay`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
                })
                const data = await res.json()
                if (!res.ok) throw new Error(data.error)
                setInvoice({ ...invoice, status: data.status, paidAt: data.paidAt })
                setNotice('Payment received. Thank you!')
            } catch (error: any) {
                setNotice(error?.message || 'Payment could not be recorded. Please contact our office.')
            } finally {
                setPaying(false)
            }
            return
        }
        if (!payByCard) {
            setNotice(`Please mail your check to the address on this bill, or message our office for ACH details. Quote ${invoice.invoiceNumber} with your payment. To pay online now, select Credit Card below.`)
            return
        }
        setPaying(true)
        setNotice('')
        try {
            const res = await fetch(`/api/invoices/${params.id}/payment-link`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            })
            const data = await res.json()
            if (!res.ok || !data.url) throw new Error()
            window.location.href = data.url
        } catch {
            setNotice('Card payment is not available right now. Please try again later or contact our office.')
            setPaying(false)
        }
    }

    const handlePrint = () => {
        window.print()
    }

    if (loading) return <div className="p-20 text-center font-black uppercase text-muted-foreground">Loading Secure Bill...</div>
    if (!invoice) return <div className="p-20 text-center">Bill not found.</div>

    const isPaid = invoice.status === 'PAID'
    const fee = isPaid ? invoice.processingFee || 0 : payByCard ? cardFee(invoice) : 0
    const otherLines = [
        ['Expedited Delivery', invoice.expediteFee],
        ['Read & Sign', invoice.readAndSignFee],
        ['Mini Transcript', invoice.miniFee],
        ['Index', invoice.indexFee],
        ['Extra Certified Original', invoice.extraCertOriginalFee],
        ['CART Services', invoice.cartFee],
        ['Location / Travel', invoice.locationBaseFee],
        ['Paper Delivery', invoice.paperDeliveryFee],
        ['Pre-billed Review', invoice.preBilledReviewFee],
        ['Cancellation Fee', invoice.cancellationFee],
    ].filter(([, amount]) => amount > 0) as [string, number][]
    // The minimum booking fee and manual adjustments are part of the total, not the subtotal
    const adjustment = amountDue(invoice) - invoice.subtotal - invoice.tax - (invoice.lateFee || 0)

    return (
        <div className="min-h-screen bg-muted pb-20 font-serif">
            {/* Control Bar (Hidden on Print) */}
            <div className="bg-card border-b px-8 py-4 flex items-center justify-between sticky top-0 z-50 print:hidden">
                <button onClick={() => router.back()} className="flex items-center gap-2 text-sm font-bold text-muted-foreground hover:text-foreground transition-colors">
                    <ArrowLeft className="h-4 w-4" /> Back to Ledger
                </button>
                <div className="flex items-center gap-4">
                    <button onClick={handlePrint} className="flex items-center gap-2 px-6 py-2 bg-gray-100 rounded-lg text-xs font-black uppercase hover:bg-gray-200 transition-all">
                        <Printer className="h-4 w-4" /> Print / PDF
                    </button>
                    {!isPaid && (
                        <button onClick={handleSettle} disabled={paying} className="flex items-center gap-2 px-6 py-2 bg-primary text-white rounded-lg text-xs font-black uppercase shadow-lg shadow-primary/20 hover:scale-105 transition-all">
                            <CreditCard className="h-4 w-4" /> {paying ? 'Opening...' : 'Settle Bill'}
                        </button>
                    )}
                </div>
            </div>

            {notice && (
                <p role="status" className="max-w-[850px] mx-auto mt-6 p-4 rounded-2xl bg-card border border-primary/30 text-sm font-semibold text-foreground font-sans print:hidden">{notice}</p>
            )}

            {/* Elite Invoice Template */}
            <div className="max-w-[850px] mx-auto my-12 bg-card shadow-2xl p-16 print:shadow-none print:my-0 min-h-[1100px] relative">

                {/* Header Section */}
                <div className="flex justify-between items-start mb-16 border-b-2 border-gray-900 pb-10">
                    <div>
                        <h1 className="text-3xl font-black tracking-tighter text-foreground uppercase leading-none mb-4">Marina Dubson</h1>
                        <div className="text-xs font-bold text-gray-600 space-y-1 uppercase tracking-widest">
                            <p>Marina Dubson Stenographic Services, LLC</p>
                            <p>12A Saturn Lane</p>
                            <p>Staten Island, NY 10314</p>
                            <p>(917) 494-1859</p>
                            <p>marina@dubsonstenoservices.com</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="inline-block py-2 px-6 border-2 border-gray-900 mb-6">
                            <h2 className="text-2xl font-black text-foreground uppercase tracking-widest">Bill</h2>
                        </div>
                        <div className="text-xs font-black text-foreground space-y-2 uppercase text-right">
                            <p>JOB # {invoice.jobNumber}</p>
                            <p>DATE: {format(new Date(invoice.invoiceDate), 'MM/dd/yy')}</p>
                            <p>VOUCHER: {invoice.invoiceNumber}</p>
                        </div>
                    </div>
                </div>

                <div className="mb-10 text-center">
                    <p className="text-[10px] font-black italic text-muted-foreground uppercase tracking-[0.2em]">“Committed to accuracy, high quality and excellent customer service”</p>
                </div>

                {/* Main Table */}
                <div className="w-full">
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="border-b-2 border-gray-900">
                                <th className="text-left py-4 font-black uppercase tracking-widest">Service Description</th>
                                <th className="text-center py-4 font-black uppercase tracking-widest">Unit Value</th>
                                <th className="text-center py-4 font-black uppercase tracking-widest">Order</th>
                                <th className="text-right py-4 font-black uppercase tracking-widest">Subtotal</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {/* Original */}
                            <tr className="group">
                                <td className="py-6">
                                    <p className="font-black text-foreground uppercase">Original Transcript</p>
                                    <p className="text-[10px] text-muted-foreground font-medium italic">({invoice.pages}pgs x ${invoice.pageRate.toFixed(2)})</p>
                                </td>
                                <td className="text-center font-bold">${invoice.pageRate.toFixed(2)}pp</td>
                                <td className="text-center font-bold">{invoice.originalCopies}</td>
                                <td className="text-right font-black text-foreground">${(invoice.pages * invoice.pageRate * invoice.originalCopies).toFixed(2)}</td>
                            </tr>

                            {/* Copy */}
                            {invoice.additionalCopies > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Transcript Copies</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">({invoice.pages}pgs x ${invoice.copyRate.toFixed(2)})</p>
                                    </td>
                                    <td className="text-center font-bold">${invoice.copyRate.toFixed(2)}pp</td>
                                    <td className="text-center font-bold">{invoice.additionalCopies}</td>
                                    <td className="text-right font-black text-foreground">${(invoice.pages * invoice.copyRate * invoice.additionalCopies).toFixed(2)}</td>
                                </tr>
                            )}

                            {/* Appearance & Congestion */}
                            <tr>
                                <td className="py-6">
                                    <p className="font-black text-foreground uppercase">Appearance Fee & Operational Processing</p>
                                    <p className="text-[10px] text-muted-foreground font-medium italic">Base Appearance + Operational Surcharge</p>
                                </td>
                                <td className="text-center font-bold">${((invoice.appearanceFee || 0) + (invoice.congestionFee || 0)).toFixed(2)}</td>
                                <td className="text-center font-bold">1</td>
                                <td className="text-right font-black text-foreground">${((invoice.appearanceFee || 0) + (invoice.congestionFee || 0)).toFixed(2)}</td>
                            </tr>

                            {/* Realtime */}
                            {invoice.realtimeFee > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Realtime Feed</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">({invoice.pages}pgs x $1.50 per device)</p>
                                    </td>
                                    <td className="text-center font-bold">$1.50pp</td>
                                    <td className="text-center font-bold">{invoice.realtimeDevices || 1}</td>
                                    <td className="text-right font-black text-foreground">${invoice.realtimeFee.toFixed(2)}</td>
                                </tr>
                            )}

                            {/* Roughs */}
                            {invoice.roughFee > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Rough Draft / Immediate Access</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">(+$1.25 per page per order)</p>
                                    </td>
                                    <td className="text-center font-bold">$1.25pp</td>
                                    <td className="text-center font-bold">1</td>
                                    <td className="text-right font-black text-foreground">${invoice.roughFee.toFixed(2)}</td>
                                </tr>
                            )}

                            {/* Videographer */}
                            {invoice.videographerFee > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Videography Services</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">(+$1.25 per page)</p>
                                    </td>
                                    <td className="text-center font-bold">$1.25pp</td>
                                    <td className="text-center font-bold">1</td>
                                    <td className="text-right font-black text-foreground">${invoice.videographerFee.toFixed(2)}</td>
                                </tr>
                            )}

                            {/* Interpreter */}
                            {invoice.interpreterFee > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Interpreter Coordination</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">(+$1.25 per page)</p>
                                    </td>
                                    <td className="text-center font-bold">$1.25pp</td>
                                    <td className="text-center font-bold">1</td>
                                    <td className="text-right font-black text-foreground">${invoice.interpreterFee.toFixed(2)}</td>
                                </tr>
                            )}

                            {/* Expert */}
                            {invoice.expertFee > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Expert Witness Coordination</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">(+$2.00 per page)</p>
                                    </td>
                                    <td className="text-center font-bold">$2.00pp</td>
                                    <td className="text-center font-bold">1</td>
                                    <td className="text-right font-black text-foreground">${invoice.expertFee.toFixed(2)}</td>
                                </tr>
                            )}

                            {/* Afterhours */}
                            {invoice.afterHoursFee > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Afterhours Surcharge</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">($100 per hour after 5:30 PM)</p>
                                    </td>
                                    <td className="text-center font-bold">$100.00/hr</td>
                                    <td className="text-center font-bold">{invoice.afterHoursCount || 1}</td>
                                    <td className="text-right font-black text-foreground">${invoice.afterHoursFee.toFixed(2)}</td>
                                </tr>
                            )}

                            {/* Wait Time */}
                            {invoice.waitTimeFee > 0 && (
                                <tr>
                                    <td className="py-6">
                                        <p className="font-black text-foreground uppercase">Wait Time Surcharge</p>
                                        <p className="text-[10px] text-muted-foreground font-medium italic">($100 per hour after 30 minutes)</p>
                                    </td>
                                    <td className="text-center font-bold">$100.00/hr</td>
                                    <td className="text-center font-bold">{invoice.waitTimeCount || 1}</td>
                                    <td className="text-right font-black text-foreground">${invoice.waitTimeFee.toFixed(2)}</td>
                                </tr>
                            )}

                            {otherLines.map(([label, amount]) => (
                                <tr key={label}>
                                    <td className="py-6"><p className="font-black text-foreground uppercase">{label}</p></td>
                                    <td className="text-center font-bold">${amount.toFixed(2)}</td>
                                    <td className="text-center font-bold">1</td>
                                    <td className="text-right font-black text-foreground">${amount.toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Summary Section */}
                <div className="mt-20 grid grid-cols-1 md:grid-cols-2 gap-12">
                    {/* Payment Selection for Task 7 */}
                    <div className={`space-y-6 print:hidden ${isPaid ? 'invisible' : ''}`}>
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Secure Payment Selection</h4>
                        <div className="grid grid-cols-1 gap-4">
                            <button
                                onClick={() => setPayByCard(false)}
                                className={`p-6 rounded-3xl border-2 transition-all text-left flex items-center justify-between group
                                    ${!payByCard ? 'border-primary bg-primary/5 shadow-xl' : 'border-border hover:border-border bg-card'}`}
                            >
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">Standard Settlement</p>
                                    <h5 className="text-sm font-black text-foreground uppercase">Check/ACH Transfer</h5>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase mt-1">No additional processing fees</p>
                                </div>
                                <div className={`h-8 w-8 rounded-full border-2 flex items-center justify-center transition-all ${!payByCard ? 'bg-primary border-primary text-white' : 'border-border'}`}>
                                    {!payByCard && <Check className="h-4 w-4" />}
                                </div>
                            </button>

                            {invoice.cardPayments && <button
                                onClick={() => setPayByCard(true)}
                                className={`p-6 rounded-3xl border-2 transition-all text-left flex items-center justify-between group
                                    ${payByCard ? 'border-indigo-600 bg-indigo-50/30 shadow-xl' : 'border-border hover:border-border bg-card'}`}
                            >
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 mb-1">Express Clearance</p>
                                    <h5 className="text-sm font-black text-foreground uppercase">Credit Card</h5>
                                    <p className="text-[10px] font-bold text-indigo-400 uppercase mt-1">Automated 3.5% convenience fee</p>
                                </div>
                                <div className={`h-8 w-8 rounded-full border-2 flex items-center justify-center transition-all ${payByCard ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-border'}`}>
                                    {payByCard && <Check className="h-4 w-4" />}
                                </div>
                            </button>}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex justify-between items-center text-xs font-black uppercase tracking-widest text-muted-foreground">
                            <span>Subtotal</span>
                            <span className="text-foreground font-serif">${invoice.subtotal.toFixed(2)}</span>
                        </div>
                        {Math.abs(adjustment) >= 0.01 && (
                            <div className="flex justify-between items-center text-xs font-black uppercase tracking-widest text-muted-foreground">
                                <span>{adjustment > 0 ? 'Minimum Fee Adjustment' : 'Adjustment'}</span>
                                <span className="text-foreground font-serif">{adjustment < 0 ? '-' : ''}${Math.abs(adjustment).toFixed(2)}</span>
                            </div>
                        )}
                        {invoice.tax > 0 && (
                            <div className="flex justify-between items-center text-xs font-black uppercase tracking-widest text-muted-foreground">
                                <span>Sales Tax</span>
                                <span className="text-foreground font-serif">${invoice.tax.toFixed(2)}</span>
                            </div>
                        )}
                        {(invoice.lateFee || 0) > 0 && (
                            <div className="flex justify-between items-center text-xs font-black uppercase tracking-widest text-rose-500">
                                <span>Late Payment Fee</span>
                                <span className="font-serif">+${invoice.lateFee.toFixed(2)}</span>
                            </div>
                        )}
                        {fee > 0 && (
                            <div className="flex justify-between items-center text-xs font-black uppercase tracking-widest text-indigo-600">
                                <span>Processing Fee (3.5%)</span>
                                <span className="font-serif">+${fee.toFixed(2)}</span>
                            </div>
                        )}
                        <div className={`flex justify-between items-center p-6 text-white transition-colors duration-500 ${payByCard ? 'bg-indigo-900' : 'bg-gray-900'}`}>
                            <span className="text-xs font-black uppercase tracking-[0.3em] font-poppins">{isPaid ? 'Total Paid' : 'Total Due'}</span>
                            <span className="text-2xl font-black font-serif">${(amountDue(invoice) + fee).toFixed(2)}</span>
                        </div>
                    </div>
                </div>

                {/* Footer Notes */}
                <div className="mt-32 border-t pt-10">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-4">Tactical Notes:</h4>
                    <p className="text-xs font-bold text-gray-600 leading-relaxed uppercase">
                        {invoice.notes || "Professional services rendered for legal proceeding. Payment constitutes acceptance of final transcript accuracy."}
                    </p>
                </div>

                <div className="absolute bottom-16 left-16 right-16 flex justify-between items-end opacity-20 print:bottom-10">
                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Electronic Verification Point: MD-{invoice.id.slice(-8).toUpperCase()}</p>
                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Page 01 of 01</p>
                </div>
            </div>
        </div>
    )
}
