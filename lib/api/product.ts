const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000"

export const getproduct = async () =>{
    const res = await fetch(`${BASE_URL}/product`)
    return res.json()
 }